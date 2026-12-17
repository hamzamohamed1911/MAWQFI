"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "../ui/form";
import { CountryCode } from "libphonenumber-js/core";
import { useLocale, useTranslations } from "next-intl";
import { getLocaleDirection } from "@/i18n/routing";
import { PhoneInputField } from "./phone-input-field";
import { BookingInput } from "@/lib/schemas/booking.schema";
import { UseFormReturn } from "react-hook-form";
import { Input } from "../ui/input";
import Image from "next/image";
import { Globe } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Button } from "../ui/button";
import { ParkingZone } from "@/lib/zones";
import {
  SAUDI_PLATE_TYPES,
  SAUDI_PLATE_TYPE_IDS,
  type SaudiPlateType,
  isValidSaudiPlate,
  sanitizePlateDigits,
  sanitizePlateLetters,
  toArabicPlateDigits,
  toArabicPlateLetters,
} from "@/lib/utils/saudi-plate";
import { ZoneCard } from "./zone-card";

const PLATE_TYPE_LABEL_KEYS = {
  private: "plateTypePrivate",
  public_transport: "plateTypePublic",
  diplomatic: "plateTypeDiplomatic",
  temporary: "plateTypeTemporary",
  commercial: "plateTypeCommercial",
} as const satisfies Record<SaudiPlateType, string>;

/** Segmented pill tab: the active plate kind is filled with the brand green. */
const PLATE_TAB_TRIGGER_CLASS =
  "flex h-full min-w-0 cursor-pointer flex-row items-center justify-center gap-2 rounded-full px-3 text-center text-sm font-semibold text-natural-800 transition-colors hover:bg-white/70 hover:text-natural-1000 md:text-base dark:text-natural-200 dark:hover:bg-white/10 dark:hover:text-white data-[state=active]:bg-primary-500 data-[state=active]:text-white data-[state=active]:shadow-sm data-[state=active]:hover:bg-primary-500";

/** Shape under the KSA strip: a polygon, a dot ("") or nothing (null). */
function PlateSymbol({
  symbol,
  className,
}: {
  symbol: string | null;
  className?: string;
}) {
  // No shape (diplomatic): keep an empty box of the same size so the plate
  // and the chip keep their height when switching types.
  if (symbol === null) {
    return <span className={className} aria-hidden="true" />;
  }

  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
    >
      {symbol ? <polygon points={symbol} /> : <circle cx="8" cy="8" r="6" />}
    </svg>
  );
}

/**
 * Moves focus to the other plate cell with a short green flash and scale-up,
 * so the user sees where the typed digit or letter went.
 */
function focusPlateCell(input: HTMLInputElement | null) {
  if (!input) return;

  input.focus();

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  input.animate(
    [
      { backgroundColor: "rgba(80, 168, 71, 0.25)", transform: "scale(1.06)" },
      {},
    ],
    { duration: 350, easing: "ease-out" },
  );
}

type PersonalDataProps = {
  zone: ParkingZone | null;
  form: UseFormReturn<BookingInput>;
  isSubmitting: boolean;
  onContinue: () => void | Promise<void>;
};

const PersonalData = ({
  form,
  isSubmitting,
  zone,
  onContinue,
}: PersonalDataProps) => {
  type Country = CountryCode;

  const DEFAULT_COUNTRY: Country = "SA";

  const t = useTranslations("HomePage");
  const dir = getLocaleDirection(useLocale());
  type PlateType = "saudi" | "other";

  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [isContinuing, setIsContinuing] = useState(false);
  const [plateType, setPlateType] = useState<PlateType>(() =>
    form.getValues("plate_type") === null ? "other" : "saudi",
  );
  // Start from the form value (kept when the shopper retries a payment).
  const [saudiPlateType, setSaudiPlateType] = useState<SaudiPlateType>(
    () => form.getValues("plate_type") ?? "private",
  );
  const plateStrip = SAUDI_PLATE_TYPES[saudiPlateType];

  // plate_type goes to checkout: the chosen type for a Saudi plate, null otherwise.
  function selectSaudiPlateType(id: SaudiPlateType) {
    setSaudiPlateType(id);
    form.setValue("plate_type", id, { shouldDirty: true });
  }

  const numbersInputRef = useRef<HTMLInputElement>(null);
  const lettersInputRef = useRef<HTMLInputElement>(null);
  const plateValue = form.watch("plate");
  const continueDisabled = isSubmitting || isContinuing;

  // The Saudi plate cells are read straight from the form value.
  const plateMatch = (plateValue ?? "").match(
    /^([\d\u0660-\u0669\u06f0-\u06f9]*)(.*)$/,
  );
  const numbers = sanitizePlateDigits(plateMatch?.[1] ?? "");
  const letters = sanitizePlateLetters(plateMatch?.[2] ?? "");

  useEffect(() => {
    if (plateType !== "saudi" || !plateValue) {
      return;
    }

    const nextPlate = `${numbers}${letters}`;

    if (nextPlate !== plateValue) {
      form.setValue("plate", nextPlate, {
        shouldValidate: true,
      });
    }
  }, [plateValue, plateType, numbers, letters, form]);

  // Digits go to the numbers cell and letters to the letters cell, whichever
  // cell they were typed in; Arabic digits and letters become their Latin form.
  function handleSaudiPlateInput(raw: string, cell: "numbers" | "letters") {
    const typedDigits = sanitizePlateDigits(raw);
    const typedLetters = sanitizePlateLetters(raw);

    const nextNumbers =
      cell === "numbers"
        ? typedDigits
        : sanitizePlateDigits(`${numbers}${typedDigits}`);
    const nextLetters =
      cell === "letters"
        ? typedLetters
        : sanitizePlateLetters(`${letters}${typedLetters}`);

    form.setValue("plate", `${nextNumbers}${nextLetters}`, {
      shouldValidate: true,
      shouldDirty: true,
    });

    if (cell === "numbers" && typedLetters) {
      focusPlateCell(lettersInputRef.current);
    }

    if (cell === "letters" && typedDigits) {
      focusPlateCell(numbersInputRef.current);
    }
  }

  async function handleContinue() {
    setIsContinuing(true);

    try {
      const plate = form.getValues("plate").trim();

      if (!plate) {
        form.setError("plate", {
          type: "manual",
          message: t("validation-plate-required"),
        });

        return;
      }

      if (plateType === "saudi" && !isValidSaudiPlate(plate)) {
        form.setError("plate", {
          type: "manual",
          message: t("validation-plate-invalid"),
        });

        return;
      }

      form.clearErrors("plate");

      await onContinue();
    } finally {
      setIsContinuing(false);
    }
  }
  return (
    <div className="flex flex-col gap-4">
      {zone ? <ZoneCard zone={zone} /> : null}

      <FormField
        control={form.control}
        name="plate"
        render={() => (
          <FormItem>
            <div className="flex items-center justify-start gap-1">
              <FormLabel className="font-semibold text-lg">
                {t("plate-number")}
              </FormLabel>

              <span className="text-2xl text-red-500">*</span>
            </div>

            <Tabs
              value={plateType}
              onValueChange={(value) => {
                const nextPlateType = value as PlateType;
                setPlateType(nextPlateType);
                form.setValue(
                  "plate_type",
                  nextPlateType === "saudi" ? saudiPlateType : null,
                  { shouldDirty: true },
                );
                form.clearErrors("plate");
              }}
            >
              <TabsList className="grid h-13 w-full grid-cols-2 gap-1 rounded-full border border-natural-200 bg-natural-100 p-1 dark:border-natural-800 dark:bg-natural-900">
                <TabsTrigger value="saudi" className={PLATE_TAB_TRIGGER_CLASS}>
                  <Image
                    alt=""
                    width={20}
                    height={20}
                    src="/icons/Saudi_Arabia.svg"
                    className="size-5 shrink-0"
                  />
                  <span className="truncate">{t("saudiPlate")}</span>
                </TabsTrigger>

                <TabsTrigger value="other" className={PLATE_TAB_TRIGGER_CLASS}>
                  <Globe className="size-5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t("other")}</span>
                </TabsTrigger>
              </TabsList>
              <TabsContent value="saudi">
                {/*  Saudi plate type */}
                {/* Tabs render dir="ltr", so set the page direction here. */}
                <div dir={dir} className="mb-4 flex flex-col  gap-2 ">
                  <p className="text-sm font-semibold">
                    {t("plateType")} <span className="text-red-500">*</span>
                  </p>
                  <div
                    className="flex flex-wrap gap-2"
                    role="group"
                    aria-label={t("plateType")}
                  >
                    {SAUDI_PLATE_TYPE_IDS.map((id) => {
                      const item = SAUDI_PLATE_TYPES[id];
                      const selected = saudiPlateType === id;

                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={selected}
                          disabled={continueDisabled}
                          onClick={() => selectSaudiPlateType(id)}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-full border py-1 ps-1 pe-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                            selected
                              ? "border-primary-500 bg-primary-500/10 text-primary"
                              : "border-neutral-300 text-neutral-600 hover:text-foreground dark:border-neutral-500 dark:text-white"
                          }`}
                        >
                          <span
                            className="flex size-5 items-center justify-center rounded-full border border-neutral-300 bg-white text-black dark:border-neutral-500"
                            style={
                              item.stripBg
                                ? {
                                    backgroundColor: item.stripBg,
                                    color: item.stripText ?? undefined,
                                  }
                                : undefined
                            }
                          >
                            <PlateSymbol
                              symbol={item.symbol}
                              className="size-3"
                            />
                          </span>
                          {t(PLATE_TYPE_LABEL_KEYS[id])}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/*  Saudi plate */}
                <div className="w-full flex justify-start max-w-full">
                  <FormControl dir="ltr">
                    <div className="flex w-fit overflow-hidden rounded-xl border-2 border-black dark:border-white">
                      {/* Main plate */}
                      <div className="grid md:w-90 w-full grid-cols-2 grid-rows-2">
                        {/* Numbers Input */}
                        <div className="flex items-center justify-center border-b-2 border-r-2 border-black dark:border-white">
                          <Input
                            ref={numbersInputRef}
                            value={numbers}
                            onChange={(e) =>
                              handleSaudiPlateInput(e.target.value, "numbers")
                            }
                            inputMode="numeric"
                            autoComplete="off"
                            placeholder="...."
                            disabled={continueDisabled}
                            className="h-full w-full border-0 text-center lg:text-2xl md:text-xl text-lg shadow-none focus-visible:ring-0"
                          />
                        </div>

                        {/* Letters Input */}
                        <div className="flex items-center justify-center border-b-2 border-black dark:border-white">
                          <Input
                            ref={lettersInputRef}
                            value={letters}
                            onChange={(e) =>
                              handleSaudiPlateInput(e.target.value, "letters")
                            }
                            autoComplete="off"
                            autoCapitalize="characters"
                            placeholder="A A A"
                            disabled={continueDisabled}
                            className="h-full w-full border-0 text-center lg:text-2xl md:text-xl text-lg shadow-none focus-visible:ring-0"
                          />
                        </div>

                        {/* Numbers Result */}
                        <div className="flex items-center justify-center border-r-2 border-black dark:border-white lg:text-2xl md:text-xl text-lg text-gray-300">
                          <span
                            className={numbers ? "text-foreground" : undefined}
                          >
                            {numbers ? toArabicPlateDigits(numbers) : "٠٠٠٠"}
                          </span>
                        </div>

                        {/* Arabic match for the entered Latin letters */}
                        <div className="flex items-center justify-center lg:text-2xl md:text-xl text-lg text-gray-300">
                          <span
                            className={letters ? "text-foreground" : undefined}
                          >
                            {letters ? toArabicPlateLetters(letters) : "أ أ أ"}
                          </span>
                        </div>
                      </div>

                      {/* Saudi Section */}
                      <div
                        className="flex w-13.75 flex-col items-center justify-center gap-1 border-l-2 border-black dark:border-white py-2"
                        style={
                          plateStrip.stripBg
                            ? {
                                backgroundColor: plateStrip.stripBg,
                                color: plateStrip.stripText ?? undefined,
                              }
                            : undefined
                        }
                      >
                        <Image
                          alt={t("saudiArabiaAlt")}
                          width={25}
                          height={25}
                          src="/icons/Saudi_Arabia.svg"
                        />

                        <p className="text-[7px] font-semibold">السعودية</p>

                        <span className="flex flex-col items-center text-[10px] leading-3">
                          <span>K</span>
                          <span>S</span>
                          <span>A</span>
                        </span>

                        <PlateSymbol
                          symbol={plateStrip.symbol}
                          className="size-3"
                        />
                      </div>
                    </div>
                  </FormControl>
                </div>
              </TabsContent>
              {/*  other plate */}
              <TabsContent value="other">
                <FormItem className="flex flex-col gap-2">
                  <FormLabel className="font-semibold text-natural-1000 dark:text-white text-xl">
                    {t("plate-number")}
                  </FormLabel>
                  <FormControl dir="ltr">
                    <Input
                      value={plateValue}
                      className="border h-12 border-neutral-200 dark:border-white rounded-lg"
                      onChange={(e) => {
                        form.setValue("plate", e.target.value, {
                          shouldValidate: true,
                          shouldDirty: true,
                        });
                      }}
                      inputMode="text"
                      maxLength={10}
                      placeholder="X Y Z 1 2 3 4"
                      disabled={continueDisabled}
                    />
                  </FormControl>

                  <p className="text-neutral-500 text-sm">
                    {t("plate-number-hint")}
                  </p>
                </FormItem>
              </TabsContent>
            </Tabs>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="phone"
        render={({ field }) => (
          <FormItem>
            <div className="flex items-center justify-start gap-1">
              <FormLabel className="font-semibold">
                {t("contact-information")}
              </FormLabel>
              <span className="text-2xl text-red-500">*</span>
            </div>

            <FormControl>
              <PhoneInputField
                country={country}
                phoneCountry={form.watch("phone_country")}
                phoneNumber={field.value}
                onPhoneCountryChange={(nextCountry) => {
                  setCountry(nextCountry);

                  form.setValue("phone_country", nextCountry, {
                    shouldValidate: true,
                    shouldDirty: true,
                  });
                }}
                onPhoneNumberChange={field.onChange}
                disabled={continueDisabled}
                placeholder={t("phone-placeholder")}
              />
            </FormControl>

            <FormMessage />
          </FormItem>
        )}
      />
      <div className="flex w-full justify-end">
        <Button
          type="button"
          className="w-full rounded-full md:w-36 h-12  text-base font-semibold"
          disabled={continueDisabled}
          onClick={() => void handleContinue()}
        >
          {t("Continue")}
        </Button>
      </div>
    </div>
  );
};

export default PersonalData;
