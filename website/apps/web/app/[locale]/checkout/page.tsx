'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useRouter } from '@/i18n/navigation';
import { Loader2, Truck, Check, AlertTriangle, Phone, BookOpen, MapPin, Tag, X } from 'lucide-react';
import { useCartStore } from '@/store/cart';
import { api } from '@/lib/api';
import { formatPrice } from '@/lib/money';
import {
  detectZone,
  isCanaryIslands,
  applyFreeShipping,
  SHIPPING_MAIN_COUNTRIES,
  SHIPPING_OTHER_COUNTRIES,
  ShippingOption,
  ShippingZone,
} from '@/lib/shippingRates';
import { ALL_COUNTRY_CODES, countryName, sortByCountryName } from '@/lib/countries';
import { whatsappUrl, formatWhatsappDisplay, getFreeShippingThresholds } from '@/lib/settings';
import { useSettings } from '@/components/providers/SettingsProvider';
import { PICKUP_METHOD_ID, PICKUP_PLACE } from '@/lib/pickup';
import PickupInfo from '@/components/shop/PickupInfo';
import PackColorsNote from '@/components/shop/PackColorsNote';
import { lineKey } from '@/store/cart.rules';
import GiftPicker from '@/components/checkout/GiftPicker';
import CheckoutSuggestions from '@/components/checkout/CheckoutSuggestions';
import {
  GiftSelection,
  giftLabel,
  giftStatus,
  selectedCount,
  useCurrentPromotion,
} from '@/lib/giftPromotion';
import { PaymentAction, useApplePayAvailable, useAvailablePaymentMethods } from '@/lib/payments';
import { savePendingPurchase } from '@/lib/analytics';
import { pixelInitiateCheckout } from '@/lib/metaPixel';
import { buildSurveyOptIn, savePendingSurvey } from '@/lib/customerReviews';

const NOTES_MAX_LENGTH = 500;
/** Pausa na escrita do código postal antes de pedir as opções de envio. */
const SHIPPING_QUOTE_DEBOUNCE_MS = 400;

type PaymentMethod = 'mbway' | 'multibanco' | 'card' | 'applepay' | 'googlepay' | 'transfer' | 'cash';
type DeliveryMode = 'ship' | 'pickup';

const PAYMENT_METHOD_API: Record<PaymentMethod, string> = {
  mbway:      'MBWAY',
  multibanco: 'MULTIBANCO',
  card:       'CARD',
  applepay:   'APPLE_PAY',
  googlepay:  'GOOGLE_PAY',
  transfer:   'BANK_TRANSFER',
  cash:       'CASH',
};

interface AppliedDiscount {
  code: string;
  type: 'PERCENTAGE' | 'FIXED';
  value: number;
}

/** Mesmo cálculo do servidor: só sobre os produtos e nunca acima do subtotal. */
function discountAmountFor(discount: AppliedDiscount, subtotal: number) {
  const raw = discount.type === 'PERCENTAGE' ? (subtotal * discount.value) / 100 : discount.value;
  return Math.round(Math.min(Math.max(raw, 0), subtotal) * 100) / 100;
}

interface CheckoutForm {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  // Morada de faturação
  address: string;
  city: string;
  postalCode: string;
  country: string;
  // Morada de entrega alternativa
  shipAddress?: string;
  shipCity?: string;
  shipPostalCode?: string;
  shipCountry?: string;
  // Fatura
  wantsInvoice: boolean;
  nif?: string;
  companyName?: string;
  notes?: string;
}

/* ── Postal code format by country ─────────────────────────────────────── */
const POSTAL_FORMATS: Record<string, { placeholder: string; pattern: RegExp; hint: string }> = {
  PT: { placeholder: '0000-000', pattern: /^\d{4}-?\d{3}$/,  hint: '0000-000' },
  ES: { placeholder: '00000',   pattern: /^\d{5}$/,           hint: '00000' },
  AT: { placeholder: '0000',    pattern: /^\d{4}$/,           hint: '0000' },
  BE: { placeholder: '0000',    pattern: /^\d{4}$/,           hint: '0000' },
  CZ: { placeholder: '000 00',  pattern: /^\d{3}\s?\d{2}$/,  hint: '000 00' },
  DK: { placeholder: '0000',    pattern: /^\d{4}$/,           hint: '0000' },
  EE: { placeholder: '00000',   pattern: /^\d{5}$/,           hint: '00000' },
  FI: { placeholder: '00000',   pattern: /^\d{5}$/,           hint: '00000' },
  FR: { placeholder: '00000',   pattern: /^\d{5}$/,           hint: '00000' },
  DE: { placeholder: '00000',   pattern: /^\d{5}$/,           hint: '00000' },
  GR: { placeholder: '000 00',  pattern: /^\d{3}\s?\d{2}$/,  hint: '000 00' },
  HU: { placeholder: '0000',    pattern: /^\d{4}$/,           hint: '0000' },
  IE: { placeholder: 'A65 F4E2',pattern: /^[A-Z0-9]{3}\s?[A-Z0-9]{4}$/i, hint: 'A65 F4E2' },
  IT: { placeholder: '00000',   pattern: /^\d{5}$/,           hint: '00000' },
  LV: { placeholder: 'LV-0000', pattern: /^(LV-)?\d{4}$/i,   hint: 'LV-0000' },
  LT: { placeholder: '00000',   pattern: /^\d{5}$/,           hint: '00000' },
  MT: { placeholder: 'ABC 1234',pattern: /^[A-Z]{3}\s?\d{4}$/i, hint: 'ABC 1234' },
  NL: { placeholder: '0000 AA', pattern: /^\d{4}\s?[A-Z]{2}$/i, hint: '0000 AA' },
  PL: { placeholder: '00-000',  pattern: /^\d{2}-?\d{3}$/,   hint: '00-000' },
  SI: { placeholder: '0000',    pattern: /^\d{4}$/,           hint: '0000' },
  SK: { placeholder: '000 00',  pattern: /^\d{3}\s?\d{2}$/,  hint: '000 00' },
  SE: { placeholder: '000 00',  pattern: /^\d{3}\s?\d{2}$/,  hint: '000 00' },
};

function getPostalFormat(country: string) {
  return POSTAL_FORMATS[country] ?? { placeholder: '00000', pattern: /^.{3,}$/, hint: '' };
}

/* ── Country Select ─────────────────────────────────────────────────────── */
// Com envio: países das zonas de envio. Só ebooks: todos (Portugal primeiro).
function countryGroups(isDigital: boolean, locale: string): [readonly string[], string[]] {
  if (isDigital) return [['PT'], sortByCountryName(ALL_COUNTRY_CODES.filter((c) => c !== 'PT'), locale)];
  return [SHIPPING_MAIN_COUNTRIES, sortByCountryName(SHIPPING_OTHER_COUNTRIES, locale)];
}

function CountrySelect({ value, onChange, error, isDigital = false }: {
  value: string;
  onChange: (v: string) => void;
  error?: boolean;
  isDigital?: boolean;
}) {
  const t = useTranslations('checkout');
  const locale = useLocale();
  const [main, others] = useMemo(() => countryGroups(isDigital, locale), [isDigital, locale]);
  const option = (code: string) => <option key={code} value={code}>{countryName(code, locale)}</option>;
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`input ${error ? 'border-red-400' : ''}`}
    >
      <option value="">{t('select_country')}</option>
      {main.map(option)}
      <option value="__sep__" disabled>──────────────</option>
      {others.map(option)}
    </select>
  );
}

/* ── Main Page ──────────────────────────────────────────────────────────── */
/** Uma opção de envio da Batch: descrição (service_name) e preço com IVA. */
function ShippingOptionRow({ option, selected, onSelect }: {
  option: ShippingOption;
  selected: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations('checkout');
  const locale = useLocale();
  return (
    <label
      className={`flex items-center justify-between gap-3 p-4 border-2 rounded-lg cursor-pointer transition-colors ${
        selected ? 'border-brand-primary bg-red-50' : 'border-gray-200 hover:border-gray-300'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <input type="radio" name="shipping" checked={selected} onChange={onSelect} className="accent-brand-primary flex-shrink-0" />
        <div className="min-w-0">
          <p className="font-medium text-sm break-words">{option.name}</p>
          <p className="text-xs text-gray-500">{t('vat_included')}</p>
        </div>
      </div>
      <span className="font-bold text-brand-dark whitespace-nowrap">
        {option.price === 0 ? <span className="text-brand-green">{t('free')}</span> : formatPrice(option.price, locale)}
      </span>
    </label>
  );
}

export default function CheckoutPage() {
  const t = useTranslations('checkout');
  const tGift = useTranslations('gift');
  const locale = useLocale();
  const router = useRouter();
  const settings = useSettings();
  const tCommon = useTranslations('common');
  const { items, total, clearCart, ready: cartReady } = useCartStore();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mbway');
  const [mbwayPhone, setMbwayPhone] = useState('');
  const availableMethods = useAvailablePaymentMethods();
  const applePayAvailable = useApplePayAvailable();
  const [wantsInvoice, setWantsInvoice] = useState(false);
  const [differentAddress, setDifferentAddress] = useState(false);

  // Envio
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('ship');
  const [selectedShippingId, setSelectedShippingId] = useState<string | null>(null);
  const [shippingZone, setShippingZone] = useState<ShippingZone | null>(null);
  // Opções devolvidas pela Batch (via API), com IVA e sem portes grátis
  const [quotedOptions, setQuotedOptions] = useState<ShippingOption[]>([]);
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingError, setShippingError] = useState('');
  // Incrementado pelo "Tentar novamente" para repetir a cotação
  const [quoteAttempt, setQuoteAttempt] = useState(0);

  // País (controlado fora do react-hook-form para reagir aos dropdowns)
  const [country, setCountry] = useState('PT');
  const [shipCountry, setShipCountry] = useState('PT');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  // A mensagem fica no topo e o botão no fundo: mostrá-la sempre que aparece
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);
  // Ebooks pagos: aceitação expressa da entrega imediata (perde-se o direito de livre resolução)
  const [digitalWaiver, setDigitalWaiver] = useState(false);

  // Código de desconto (o valor final é sempre recalculado pelo servidor)
  const [discountInput, setDiscountInput] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState<AppliedDiscount | null>(null);
  const [discountError, setDiscountError] = useState('');
  const [discountLoading, setDiscountLoading] = useState(false);

  // Oferta automática: o cliente escolhe obrigatoriamente a cor de cada oferta
  const { promotion } = useCurrentPromotion();
  const [giftSelection, setGiftSelection] = useState<GiftSelection>({});
  const [showGiftError, setShowGiftError] = useState(false);
  const gift = promotion && promotion.gifts.length > 0 ? giftStatus(promotion, items) : null;
  const giftsEligible = gift?.eligible ?? 0;
  const giftsChosen = selectedCount(giftSelection);
  const giftsIncomplete = giftsEligible > 0 && giftsChosen !== giftsEligible;

  // Se o carrinho diminuir, as escolhas a mais deixam de ser válidas
  useEffect(() => {
    if (giftsChosen > giftsEligible) setGiftSelection({});
  }, [giftsChosen, giftsEligible]);

  // InitiateCheckout: uma vez, quando o carrinho já tem os preços do catálogo
  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (checkoutTracked.current || !cartReady || items.length === 0) return;
    checkoutTracked.current = true;
    pixelInitiateCheckout(items.map((i) => ({ slug: i.slug ?? '', price: i.price, quantity: i.quantity })));
  }, [cartReady, items]);

  // Se o carrinho mudar, o código tem de ser revalidado (ex.: compra mínima)
  useEffect(() => {
    setAppliedDiscount(null);
  }, [total]);

  // shouldUnregister: os campos escondidos (morada no levantamento ou só ebooks, telemóvel
  // só ebooks, morada alternativa) deixam de ser validados e não bloqueiam a compra
  const { register, handleSubmit, watch, formState: { errors } } = useForm<CheckoutForm>({
    defaultValues: { country: 'PT', shipCountry: 'PT' },
    shouldUnregister: true,
  });

  const postalCode     = watch('postalCode')     ?? '';
  const shipPostalCode = watch('shipPostalCode') ?? '';

  // País e zip usados para calcular portes
  const activeCountry = differentAddress ? shipCountry : country;
  const activeZip     = (differentAddress ? shipPostalCode : postalCode).trim();

  // Opções da Batch com os portes grátis da zona aplicados ao subtotal atual
  // (limites do backoffice) — o servidor volta a calcular ao criar a encomenda.
  const shippingOptions: ShippingOption[] = useMemo(
    () => (shippingZone ? applyFreeShipping(quotedOptions, shippingZone, total, getFreeShippingThresholds(settings)) : []),
    [quotedOptions, shippingZone, total, settings],
  );
  const homeOptions = shippingOptions.filter((o) => !o.isPickupPoint);
  const pickupPointOptions = shippingOptions.filter((o) => o.isPickupPoint);
  // Por omissão, entrega ao domicílio (a Batch lista primeiro os pontos de recolha)
  const selectedShipping =
    shippingOptions.find((o) => o.id === selectedShippingId) ?? homeOptions[0] ?? shippingOptions[0] ?? null;

  function changeDeliveryMode(mode: DeliveryMode) {
    setDeliveryMode(mode);
    // No levantamento não há morada de entrega
    if (mode === 'pickup') setDifferentAddress(false);
  }

  // Detetar se todos os itens são ebooks (entrega digital, sem portes)
  const isAllEbooks = items.length > 0 && items.every((i) => i.isEbook);
  const hasEbooks   = items.some((i) => i.isEbook);
  const isPickup    = !isAllEbooks && deliveryMode === 'pickup';
  // Sem entrega em casa (só ebooks ou levantamento): a morada só é pedida com fatura com NIF
  const addressOnlyForInvoice = isAllEbooks || isPickup;

  // Métodos ligados no backoffice; Apple Pay só em dispositivos Apple e
  // pagamento em mão só com levantamento
  const paymentOptions = useMemo<PaymentMethod[]>(() => {
    if (!availableMethods) return [];
    return (Object.keys(PAYMENT_METHOD_API) as PaymentMethod[]).filter((option) => {
      if (!availableMethods[PAYMENT_METHOD_API[option] as keyof typeof availableMethods]) return false;
      if (option === 'applepay') return applePayAvailable;
      if (option === 'cash') return isPickup;
      return true;
    });
  }, [availableMethods, applePayAvailable, isPickup]);
  const mbwayAuto = availableMethods?.mbwayAuto ?? false;

  // Se o método escolhido deixar de estar disponível (ex.: mudou para envio), escolhe o primeiro
  useEffect(() => {
    if (paymentOptions.length > 0 && !paymentOptions.includes(paymentMethod)) setPaymentMethod(paymentOptions[0]);
  }, [paymentOptions, paymentMethod]);
  const needsShippingQuote = !isAllEbooks && !isPickup;
  // Só se pede a cotação com um código postal completo e válido para o país
  const canQuote = needsShippingQuote && !!activeCountry && getPostalFormat(activeCountry).pattern.test(activeZip);
  const shippingCalculated = canQuote && shippingZone !== null;

  /* ── Portes calculados automaticamente (opções e preços da Batch) ── */
  useEffect(() => {
    setSelectedShippingId(null);
    setQuotedOptions([]);
    setShippingError('');
    if (!canQuote) {
      setShippingZone(null);
      setShippingLoading(false);
      return;
    }
    const zone = detectZone(activeCountry, activeZip);
    setShippingZone(zone);
    if (zone === 'BLOCKED') {
      setShippingLoading(false);
      return;
    }

    // Espera que o cliente pare de escrever; ignora respostas de moradas anteriores
    let cancelled = false;
    setShippingLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.post('/shipping/options', { country: activeCountry, zipcode: activeZip });
        if (!cancelled) setQuotedOptions(res.data?.options ?? []);
      } catch (err: any) {
        if (!cancelled) setShippingError(err.response?.data?.message || t('shipping_quote_error'));
      } finally {
        if (!cancelled) setShippingLoading(false);
      }
    }, SHIPPING_QUOTE_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [canQuote, activeCountry, activeZip, quoteAttempt]);

  const shippingCost   = needsShippingQuote ? (selectedShipping?.price ?? 0) : 0;
  const discountAmount = appliedDiscount ? discountAmountFor(appliedDiscount, total) : 0;
  const orderTotal     = Math.max(total - discountAmount, 0) + shippingCost;

  /* ── Código de desconto ── */
  async function applyDiscount() {
    const code = discountInput.trim().toUpperCase();
    if (!code) return;
    setDiscountLoading(true);
    setDiscountError('');
    try {
      const res = await api.post('/discounts/validate', { code, subtotal: total });
      setAppliedDiscount({ code: res.data.code, type: res.data.type, value: Number(res.data.value) });
      setDiscountInput('');
    } catch (err: any) {
      setDiscountError(err.response?.data?.message || t('discount_invalid'));
    } finally {
      setDiscountLoading(false);
    }
  }

  function removeDiscount() {
    setAppliedDiscount(null);
    setDiscountError('');
  }

  /* ── Submit ── */
  const onSubmit = async (data: CheckoutForm) => {
    if (needsShippingQuote && !shippingCalculated) {
      setError(t('shipping_calculate_first'));
      return;
    }
    if (needsShippingQuote && (shippingZone === 'BLOCKED' || !selectedShipping)) {
      setError(t('shipping_unavailable'));
      return;
    }
    if (!paymentOptions.includes(paymentMethod)) {
      setError(t('payment_none'));
      return;
    }
    if (paymentMethod === 'cash' && !isPickup) {
      setError(t('cash_pickup_only'));
      return;
    }
    if (isAllEbooks && paymentMethod === 'mbway' && !mbwayPhone.trim()) {
      setError(t('mbway_phone_required'));
      return;
    }
    if (hasEbooks && !digitalWaiver) {
      setError(t('digital_waiver_required'));
      return;
    }
    if (giftsIncomplete) {
      setShowGiftError(true);
      setError(tGift('must_choose'));
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const street     = differentAddress ? data.shipAddress!    : data.address;
      const city       = differentAddress ? data.shipCity!       : data.city;
      const postalCode = differentAddress ? data.shipPostalCode! : data.postalCode;
      const orderCountry = differentAddress ? shipCountry : country;

      // Só ebooks: sem telemóvel (só o do MB WAY). Só ebooks ou levantamento: morada só com fatura com NIF
      const invoiceAddress = wantsInvoice ? { street: data.address, city: data.city, postalCode: data.postalCode } : {};
      const contact = isAllEbooks
        ? { phone: paymentMethod === 'mbway' ? mbwayPhone.trim() : undefined, country, ...invoiceAddress }
        : isPickup
          ? { phone: data.phone, country, ...invoiceAddress }
          : { phone: data.phone, street, city, postalCode, country: orderCountry };

      const res = await api.post('/orders', {
        firstName: data.firstName,
        lastName:  data.lastName,
        email:     data.email,
        ...contact,
        paymentMethod: PAYMENT_METHOD_API[paymentMethod],
        mbwayPhone:    paymentMethod === 'mbway' && mbwayAuto ? (mbwayPhone.trim() || contact.phone) : undefined,
        locale,
        wantsInvoice,
        nif:            wantsInvoice ? data.nif : undefined,
        companyName:    wantsInvoice ? data.companyName : undefined,
        shippingMethod: isAllEbooks ? 'digital' : isPickup ? PICKUP_METHOD_ID : selectedShipping!.id,
        discountCode:   appliedDiscount?.code,
        notes:          data.notes?.trim() || undefined,
        digitalWaiver:  hasEbooks ? digitalWaiver : undefined,
        gifts: Object.entries(giftSelection).map(([productId, quantity]) => ({ productId, quantity })),
        items: items.map((i) => ({
          productId: i.id,
          name:      i.name,
          price:     i.price,
          quantity:  i.quantity,
          size:      i.size,
          // Packs: cores de UM pack (sem isto a loja reparte-as sortidas)
          ...(i.packSize && i.packColors?.length ? { packColors: i.packColors } : {}),
        })),
      });
      const action: PaymentAction | null = res.data.paymentAction ?? null;
      // Evento "purchase" (GA4): enviado na página de confirmação, uma vez por encomenda
      const finite = (v: unknown) => (v !== null && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : undefined);
      savePendingPurchase({
        orderId:      res.data.id,
        total:        finite(res.data.totalAmount) ?? orderTotal,
        shipping:     finite(res.data.shippingCost),
        discountCode: res.data.discountCode ?? appliedDiscount?.code,
        lines: items.map((i) => ({
          slug: i.slug ?? '', name: i.name, price: i.price, quantity: i.quantity, size: i.size,
        })),
      });
      // Avaliações do Consumidor da Google: só encomendas com envio (sem levantamento nem só-ebooks)
      if (!isAllEbooks && !isPickup) {
        const survey = buildSurveyOptIn({
          orderId: res.data.id,
          email:   data.email,
          country: orderCountry,
        });
        if (survey) savePendingSurvey(survey);
      }
      // Cartão / Apple Pay: o carrinho só é limpo quando o pagamento for concluído
      if (action?.type === 'redirect') {
        window.location.assign(action.url);
        return;
      }
      clearCart();
      // Total calculado pelo servidor (fonte de verdade para os portes)
      const serverTotal = Number(res.data.totalAmount);
      const params = new URLSearchParams({
        order:  res.data.id,
        total:  (Number.isFinite(serverTotal) ? serverTotal : orderTotal).toFixed(2),
        method: paymentMethod,
        email:  data.email,
        ...(isPickup ? { delivery: 'pickup' } : {}),
        ...(action?.type === 'mbway' ? { auto: '1', phone: action.phone } : {}),
        ...(action?.type === 'multibanco'
          ? { entity: action.entity, ref: action.reference, ...(action.expiresAt ? { expires: action.expiresAt } : {}) }
          : {}),
      });
      router.push({ pathname: '/checkout/confirmacao', query: Object.fromEntries(params) });
    } catch (err: any) {
      setError(err.response?.data?.message || t('order_error'));
    } finally {
      setSubmitting(false);
    }
  };

  // Os preços vêm do catálogo: esperar por eles antes de mostrar totais
  if (!cartReady) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-24 text-center text-gray-500">{tCommon('loading')}</div>
    );
  }

  // Morada de faturação: nos dados pessoais com envio; só ebooks ou levantamento, só na
  // secção da fatura com NIF (nunca aparece nos dois sítios ao mesmo tempo).
  // Tem de ser função: register() só pode correr quando os campos são mostrados, senão
  // os campos escondidos ficam registados como obrigatórios e bloqueiam a encomenda.
  const renderAddressFields = () => (
    <>
      <div className="col-span-2">
        <label className="block text-sm font-medium mb-1">{t('address')} *</label>
        <input {...register('address', { required: true })} className={`input ${errors.address ? 'border-red-400' : ''}`} />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">{t('city')} *</label>
        <input {...register('city', { required: true })} className={`input ${errors.city ? 'border-red-400' : ''}`} />
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">{t('postal_code')} *</label>
        <input
          {...register('postalCode', {
            required: true,
            validate: (v) => getPostalFormat(country).pattern.test(v.trim()) || t('postal_code_invalid', { hint: getPostalFormat(country).hint }),
          })}
          className={`input ${errors.postalCode ? 'border-red-400' : ''}`}
          placeholder={getPostalFormat(country).placeholder}
        />
        {errors.postalCode && <p className="text-red-500 text-xs mt-1">{errors.postalCode.message as string}</p>}
      </div>
    </>
  );

  return (
    <div className="max-w-5xl mx-auto px-6 py-12">
      <h1 className="text-3xl font-bold text-brand-dark mb-8">{t('title')}</h1>

      {error && (
        <div ref={errorRef} role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 mb-6 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          <div className="lg:col-span-2 space-y-8">

            {/* ── Dados pessoais + morada de faturação ── */}
            <div className="card p-6">
              <h2 className="text-lg font-semibold mb-4">{t('personal_info')}</h2>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">{t('first_name')} *</label>
                  <input {...register('firstName', { required: true })} className={`input ${errors.firstName ? 'border-red-400' : ''}`} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">{t('last_name')} *</label>
                  <input {...register('lastName', { required: true })} className={`input ${errors.lastName ? 'border-red-400' : ''}`} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">{t('email')} *</label>
                  <input type="email" {...register('email', { required: true })} className={`input ${errors.email ? 'border-red-400' : ''}`} />
                </div>
                {/* Só ebooks: nome, email, país e NIF (opcional); sem telemóvel, e a morada só
                    com fatura com NIF (aparece na secção da fatura) */}
                {!isAllEbooks && (
                <div>
                  <label className="block text-sm font-medium mb-1">{t('phone')} *</label>
                  <input type="tel" {...register('phone', { required: true })} className={`input ${errors.phone ? 'border-red-400' : ''}`} placeholder="+351 9XX XXX XXX" />
                </div>
                )}
                {!addressOnlyForInvoice && renderAddressFields()}
                {/* País: com envio, só as zonas de envio; só ebooks, qualquer país (define o IVA da fatura) */}
                <div className="col-span-2">
                  <label className="block text-sm font-medium mb-1">{t('country')} *</label>
                  <CountrySelect
                    value={country}
                    onChange={setCountry}
                    error={!country}
                    isDigital={isAllEbooks}
                  />
                </div>
              </div>

              {/* Checkbox morada de entrega diferente (não há entrega em compras só digitais) */}
              {!isPickup && !isAllEbooks && (
              <div className="mt-5 pt-4 border-t border-gray-100">
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={differentAddress}
                    onChange={(e) => setDifferentAddress(e.target.checked)}
                    className="w-4 h-4 rounded accent-brand-primary"
                  />
                  <span className="text-sm font-medium text-gray-700">
                    {t('different_address')}
                  </span>
                </label>
              </div>
              )}
            </div>

            {/* ── Morada de entrega alternativa ── */}
            {differentAddress && !isPickup && !isAllEbooks && (
              <div className="card p-6 border-l-4 border-brand-primary">
                <h2 className="text-lg font-semibold mb-4">{t('shipping_address')}</h2>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="block text-sm font-medium mb-1">{t('address')} *</label>
                    <input
                      {...register('shipAddress', { required: differentAddress })}
                      className={`input ${errors.shipAddress ? 'border-red-400' : ''}`}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('city')} *</label>
                    <input
                      {...register('shipCity', { required: differentAddress })}
                      className={`input ${errors.shipCity ? 'border-red-400' : ''}`}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('postal_code')} *</label>
                    <input
                      {...register('shipPostalCode', {
                        required: differentAddress,
                        validate: (v) => !differentAddress || getPostalFormat(shipCountry).pattern.test((v ?? '').trim()) || t('postal_code_invalid', { hint: getPostalFormat(shipCountry).hint }),
                      })}
                      className={`input ${errors.shipPostalCode ? 'border-red-400' : ''}`}
                      placeholder={getPostalFormat(shipCountry).placeholder}
                    />
                    {errors.shipPostalCode && <p className="text-red-500 text-xs mt-1">{errors.shipPostalCode.message as string}</p>}
                  </div>
                  <div className="col-span-2">
                    <label className="block text-sm font-medium mb-1">{t('country')} *</label>
                    <CountrySelect
                      value={shipCountry}
                      onChange={setShipCountry}
                      error={!shipCountry}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ── Portes de envio / Entrega digital ── */}
            {isAllEbooks ? (
              <div className="card p-6 border-l-4 border-brand-green">
                <h2 className="text-lg font-semibold mb-2 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-brand-green" />
                  {t('digital_delivery')}
                </h2>
                <p className="text-sm text-gray-600">
                  {t.rich('digital_delivery_text', { strong: (c) => <strong>{c}</strong>, br: () => <br /> })}
                </p>
              </div>
            ) : (
            <div className="card p-6">
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Truck className="w-5 h-5 text-brand-primary" />
                {t('delivery')}
              </h2>

              {/* Envio por transportadora ou levantamento */}
              <div className="grid sm:grid-cols-2 gap-3 mb-5">
                {([
                  { mode: 'ship', icon: Truck, title: t('delivery_ship'), hint: t('delivery_ship_hint') },
                  { mode: 'pickup', icon: MapPin, title: t('delivery_pickup'), hint: t('delivery_pickup_hint', { place: PICKUP_PLACE }) },
                ] as const).map(({ mode, icon: Icon, title, hint }) => (
                  <label
                    key={mode}
                    className={`flex items-start gap-3 p-4 border-2 rounded-lg cursor-pointer transition-colors ${
                      deliveryMode === mode ? 'border-brand-primary bg-red-50' : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="deliveryMode"
                      checked={deliveryMode === mode}
                      onChange={() => changeDeliveryMode(mode)}
                      className="accent-brand-primary mt-1"
                    />
                    <div>
                      <p className="font-medium text-sm flex items-center gap-1.5"><Icon className="w-4 h-4" /> {title}</p>
                      <p className="text-xs text-gray-500">{hint}</p>
                    </div>
                  </label>
                ))}
              </div>

              {isPickup && <PickupInfo />}

              {/* Sem código postal válido ainda: as opções aparecem sozinhas quando estiver preenchido */}
              {!isPickup && !shippingCalculated && (
                <p className="text-sm text-gray-500 mb-4">{t('shipping_fill_hint')}</p>
              )}

              {/* Opções calculadas automaticamente */}
              {!isPickup && shippingCalculated && (
                <>
                  {/* Zona detectada */}
                  <p className="text-xs text-gray-500 font-medium uppercase tracking-wide mb-3">
                    {t('shipping_zone')} <span className="text-brand-dark">{shippingZone ? t(`zone_${shippingZone}`) : ''}</span>
                  </p>

                  {shippingLoading && (
                    <p className="flex items-center gap-2 text-sm text-gray-500 py-2">
                      <Loader2 className="w-4 h-4 animate-spin" /> {t('shipping_loading')}
                    </p>
                  )}

                  {/* Batch indisponível ou sem opções para a morada */}
                  {!shippingLoading && shippingZone !== 'BLOCKED' && (shippingError || shippingOptions.length === 0) && (
                    <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg p-4">
                      <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-semibold text-amber-800">
                          {shippingError || t('shipping_no_options')}
                        </p>
                        <button type="button" onClick={() => setQuoteAttempt((n) => n + 1)} className="mt-2 text-sm font-semibold text-amber-800 hover:underline">
                          {t('try_again')}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* País não suportado */}
                  {shippingZone === 'BLOCKED' && (
                    <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg p-4">
                      <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-semibold text-red-800">
                          {isCanaryIslands(activeCountry, activeZip) ? t('shipping_canary_title') : t('shipping_blocked_title')}
                        </p>
                        <p className="text-sm text-red-700 mt-1">
                          {isCanaryIslands(activeCountry, activeZip) ? t('shipping_canary_text') : t('shipping_blocked_text')}
                        </p>
                        <a
                          href={settings.whatsappEnabled ? whatsappUrl(settings.whatsappNumber) : `mailto:${settings.contactEmail}`}
                          target={settings.whatsappEnabled ? '_blank' : undefined}
                          rel={settings.whatsappEnabled ? 'noopener noreferrer' : undefined}
                          className="inline-flex items-center gap-1.5 mt-2 text-sm font-semibold text-red-800 hover:underline"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          {settings.whatsappEnabled ? formatWhatsappDisplay(settings.whatsappNumber) : settings.contactEmail}
                        </a>
                      </div>
                    </div>
                  )}

                  {/* Opções de envio da Batch: domicílio e pontos de recolha (service_name como descrição) */}
                  {!shippingLoading && homeOptions.length > 0 && (
                    <div className="space-y-3">
                      {homeOptions.map((opt) => (
                        <ShippingOptionRow
                          key={opt.id}
                          option={opt}
                          selected={selectedShipping?.id === opt.id}
                          onSelect={() => setSelectedShippingId(opt.id)}
                        />
                      ))}
                    </div>
                  )}
                  {!shippingLoading && pickupPointOptions.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs text-gray-500 font-medium uppercase tracking-wide mb-2">{t('pickup_points')}</p>
                      <div className="space-y-3">
                        {pickupPointOptions.map((opt) => (
                          <ShippingOptionRow
                            key={opt.id}
                            option={opt}
                            selected={selectedShipping?.id === opt.id}
                            onSelect={() => setSelectedShippingId(opt.id)}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
            )}

            {/* ── Oferta automática ── */}
            {promotion && gift && (giftsEligible > 0 || gift.missingUnits > 0) && (
              <GiftPicker
                promotion={promotion}
                eligible={giftsEligible}
                missingUnits={gift.missingUnits}
                selection={giftSelection}
                onChange={(next) => { setGiftSelection(next); setShowGiftError(false); }}
                showError={showGiftError}
              />
            )}

            {/* ── Pagamento ── */}
            <div className="card p-6">
              <h2 className="text-lg font-semibold mb-4">{t('payment')}</h2>
              <div className="space-y-3 mb-6">
                {paymentOptions.map((option) => (
                  <label
                    key={option}
                    className={`flex items-center gap-4 p-4 border-2 rounded-lg cursor-pointer transition-colors ${paymentMethod === option ? 'border-brand-primary bg-red-50' : 'border-gray-200'}`}
                  >
                    <input type="radio" value={option} checked={paymentMethod === option} onChange={() => setPaymentMethod(option)} className="accent-brand-primary" />
                    <span className="font-medium">{t(`payment_${option}`)}</span>
                  </label>
                ))}
              </div>
              {paymentOptions.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  {!availableMethods && <Loader2 className="w-4 h-4 animate-spin" />}
                  {availableMethods ? t('payment_none') : t('payment_loading')}
                </p>
              ) : paymentMethod === 'mbway' && (mbwayAuto || isAllEbooks) ? (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-800 space-y-3">
                  <p>{t(mbwayAuto ? 'mbway_auto_instructions' : 'mbway_instructions')}</p>
                  <label className="block">
                    {/* Só ebooks: não há telemóvel nos dados pessoais, por isso este é obrigatório */}
                    <span className="block text-xs font-medium text-blue-900 mb-1">
                      {t('mbway_phone_label')}{isAllEbooks && ' *'}
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      value={mbwayPhone}
                      onChange={(e) => setMbwayPhone(e.target.value)}
                      placeholder={t(isAllEbooks ? 'mbway_phone_placeholder_digital' : 'mbway_phone_placeholder')}
                      className="input bg-white"
                      required={isAllEbooks}
                    />
                  </label>
                </div>
              ) : (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-800">
                  {t(paymentMethod === 'mbway' ? 'mbway_instructions' : `${paymentMethod}_instructions`)}
                </div>
              )}
            </div>

            {/* ── Fatura ── */}
            <div className={`card p-6 border-2 ${wantsInvoice ? 'border-brand-primary' : 'border-brand-green'}`}>
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={wantsInvoice} onChange={(e) => setWantsInvoice(e.target.checked)} className="w-5 h-5 mt-0.5 accent-brand-primary flex-shrink-0" />
                <span>
                  <span className="block font-semibold text-brand-dark">{t('invoice_question')}</span>
                  <span className="block text-sm text-gray-500 mt-0.5">{t('invoice_hint')}</span>
                </span>
              </label>
              {wantsInvoice && (
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('nif')} *</label>
                    <input
                      {...register('nif', { required: wantsInvoice })}
                      className={`input ${errors.nif ? 'border-red-400' : ''}`}
                      placeholder="000000000"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('company_name')}</label>
                    <input {...register('companyName')} className="input" />
                  </div>
                  {/* Só ebooks ou levantamento: a morada só é pedida aqui, porque tem de constar da fatura com NIF */}
                  {addressOnlyForInvoice && (<>
                    <p className="col-span-2 text-xs text-gray-500">{t('invoice_address_hint')}</p>
                    {renderAddressFields()}
                  </>)}
                </div>
              )}
            </div>

            {/* ── Notas ── */}
            <div className="card p-6">
              <label htmlFor="order-notes" className="block font-medium mb-2">{t('notes_label')}</label>
              <textarea
                id="order-notes"
                {...register('notes', { maxLength: NOTES_MAX_LENGTH })}
                className="input min-h-[96px]"
                maxLength={NOTES_MAX_LENGTH}
                placeholder={t('notes_placeholder')}
              />
            </div>
          </div>

          {/* ── Resumo ── */}
          <div className="card p-6 h-fit sticky top-6">
            <h2 className="text-lg font-semibold mb-4">{t('order_summary')}</h2>
            <div className="space-y-3 mb-4">
              {items.map((item) => (
                <div key={lineKey(item)} className="flex justify-between gap-3 text-sm">
                  <div className="text-gray-700">
                    {item.name} × {item.quantity}
                    <PackColorsNote packSize={item.packSize} packColors={item.packColors} packComponents={item.packComponents} />
                  </div>
                  <span className="font-medium">{formatPrice(item.price * item.quantity, locale)}</span>
                </div>
              ))}
              {promotion && Object.entries(giftSelection).map(([productId, quantity]) => {
                const g = promotion.gifts.find((x) => x.productId === productId);
                if (!g) return null;
                return (
                  <div key={`gift-${productId}`} className="flex justify-between text-sm">
                    <span className="text-gray-700">🎁 {giftLabel(g, locale)} × {quantity}</span>
                    <span className="font-medium text-brand-green">{tGift('free')}</span>
                  </div>
                );
              })}
            </div>
            <CheckoutSuggestions />
            {/* Código de desconto */}
            <div className="border-t pt-4 mb-4">
              {appliedDiscount ? (
                <div className="flex items-center justify-between gap-2 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
                  <span className="flex items-center gap-2 text-sm text-green-800">
                    <Tag className="w-4 h-4" />
                    <code className="font-semibold">{appliedDiscount.code}</code>
                  </span>
                  <button
                    type="button"
                    onClick={removeDiscount}
                    className="text-green-700 hover:text-green-900"
                    aria-label={t('discount_remove')}
                    title={t('discount_remove')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <label htmlFor="discount-code" className="block text-sm font-medium mb-1">{t('discount_code')}</label>
                  <div className="flex gap-2">
                    <input
                      id="discount-code"
                      type="text"
                      value={discountInput}
                      onChange={(e) => { setDiscountInput(e.target.value); setDiscountError(''); }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { e.preventDefault(); applyDiscount(); }
                      }}
                      className={`input flex-1 min-w-0 uppercase ${discountError ? 'border-red-400' : ''}`}
                      maxLength={32}
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={applyDiscount}
                      disabled={discountLoading || !discountInput.trim()}
                      className="btn-secondary px-4 flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {discountLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : t('discount_apply')}
                    </button>
                  </div>
                  {discountError && <p className="text-red-500 text-xs mt-1">{discountError}</p>}
                </>
              )}
            </div>

            <div className="border-t pt-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span>{t('subtotal')}</span>
                <span>{formatPrice(total, locale)}</span>
              </div>
              {appliedDiscount && discountAmount > 0 && (
                <div className="flex justify-between text-sm text-green-700">
                  <span>{t('discount')} ({appliedDiscount.code})</span>
                  <span>−{formatPrice(discountAmount, locale)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span>{isPickup ? t('delivery_pickup') : t('shipping')}</span>
                <span className="text-gray-400">
                  {isAllEbooks || isPickup || (shippingCalculated && selectedShipping && shippingCost === 0)
                    ? <span className="text-brand-green font-medium">{t('free')}</span>
                    : !shippingCalculated
                    ? <span className="italic text-xs">{t('shipping_pending')}</span>
                    : shippingCost === 0
                    ? '—'
                    : formatPrice(shippingCost, locale)
                  }
                </span>
              </div>
              <div className="flex justify-between font-bold text-lg pt-2 border-t">
                <span>{t('total')}</span>
                <span>{formatPrice(orderTotal, locale)}</span>
              </div>
            </div>
            {hasEbooks && (
              <label className="flex items-start gap-3 mt-6 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={digitalWaiver}
                  onChange={(e) => setDigitalWaiver(e.target.checked)}
                  className="w-5 h-5 mt-0.5 flex-shrink-0 accent-brand-primary"
                  required
                />
                <span>{t('digital_waiver')}</span>
              </label>
            )}
            <button
              type="submit"
              disabled={submitting || items.length === 0 || (needsShippingQuote && (!shippingCalculated || !selectedShipping))}
              className="btn-primary w-full mt-6 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting
                ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('processing')}</>
                : <><Check className="w-4 h-4" /> {t('place_order')}</>
              }
            </button>
            {needsShippingQuote && !shippingCalculated && (
              <p className="text-xs text-gray-400 text-center mt-2">{t('shipping_calculate_to_continue')}</p>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
