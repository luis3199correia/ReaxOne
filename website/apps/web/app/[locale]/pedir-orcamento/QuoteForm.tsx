'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { isAxiosError } from 'axios';
import { Check, Loader2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { pixelLead } from '@/lib/metaPixel';

export type QuoteEntityType = 'SCHOOL' | 'CLUB' | 'OTHER';

const ENTITY_TYPES: QuoteEntityType[] = ['SCHOOL', 'CLUB', 'OTHER'];
const ENTITY_LABEL_KEYS = { SCHOOL: 'entity_school', CLUB: 'entity_club', OTHER: 'entity_other' } as const;

const MAX_QUANTITY = 10_000;
const HTTP_BAD_REQUEST = 400;
const HTTP_TOO_MANY_REQUESTS = 429;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface QuoteFormValues {
  entityType: QuoteEntityType;
  entityName: string;
  nif: string;
  contactName: string;
  email: string;
  phone: string;
  quantity: string;
  message: string;
  handDelivery: boolean;
}

interface QuoteFormProps {
  initialEntityType: QuoteEntityType;
  initialQuantity?: number;
}

/** Campo opcional: string vazia não vai para a API. */
function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

export default function QuoteForm({ initialEntityType, initialQuantity }: QuoteFormProps) {
  const t = useTranslations('quote');
  const locale = useLocale();
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState('');

  const defaultValues: QuoteFormValues = {
    entityType: initialEntityType,
    entityName: '',
    nif: '',
    contactName: '',
    email: '',
    phone: '',
    quantity: initialQuantity ? String(initialQuantity) : '',
    message: '',
    handDelivery: false,
  };

  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } =
    useForm<QuoteFormValues>({ defaultValues });
  const selectedEntity = watch('entityType');

  async function onSubmit(data: QuoteFormValues) {
    setServerError('');
    try {
      const res = await api.post('/quotes', {
        entityType:   data.entityType,
        entityName:   data.entityName.trim(),
        nif:          optional(data.nif),
        contactName:  data.contactName.trim(),
        email:        data.email.trim(),
        phone:        optional(data.phone),
        quantity:     Number(data.quantity),
        message:      optional(data.message),
        handDelivery: data.handDelivery,
        locale:       locale === 'en' ? 'en' : 'pt',
      });
      if (!res.data?.ok) {
        setServerError(t('error_generic'));
        return;
      }
      pixelLead('quote_request');
      setSent(true);
      reset(defaultValues);
    } catch (err) {
      const status = isAxiosError(err) ? err.response?.status : undefined;
      if (status === HTTP_TOO_MANY_REQUESTS) setServerError(t('error_rate_limit'));
      else if (status === HTTP_BAD_REQUEST) setServerError(t('error_validation'));
      else setServerError(t('error_generic'));
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-16 px-8 bg-brand-light rounded-2xl" role="status">
        <div className="w-16 h-16 rounded-full bg-brand-green flex items-center justify-center mb-4">
          <Check className="w-8 h-8 text-brand-dark" />
        </div>
        <h2 className="text-2xl font-black text-brand-dark mb-2">{t('success_title')}</h2>
        <p className="text-gray-600 mb-6">{t('success_text')}</p>
        <button type="button" onClick={() => setSent(false)} className="btn-secondary">
          {t('send_another')}
        </button>
      </div>
    );
  }

  const inputClass = (hasError: boolean) => `input ${hasError ? 'border-red-400 focus:ring-red-400' : ''}`;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {serverError && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm" role="alert">
          {serverError}
        </div>
      )}

      <fieldset>
        <legend className="block text-sm font-medium text-gray-700 mb-2">{t('entity_type_label')} *</legend>
        <div className="grid grid-cols-3 gap-2">
          {ENTITY_TYPES.map((type) => (
            <label
              key={type}
              className={`cursor-pointer text-center text-sm font-semibold rounded-lg border-2 px-3 py-2.5 transition-colors ${
                selectedEntity === type
                  ? 'border-brand-green bg-brand-green/15 text-brand-dark'
                  : 'border-gray-200 text-gray-600 hover:border-gray-300'
              }`}
            >
              <input type="radio" value={type} {...register('entityType')} className="sr-only" />
              {t(ENTITY_LABEL_KEYS[type])}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid sm:grid-cols-2 gap-5">
        <div>
          <label htmlFor="q-entityName" className="block text-sm font-medium text-gray-700 mb-1">{t('entity_name_label')} *</label>
          <input
            id="q-entityName"
            type="text"
            maxLength={200}
            {...register('entityName', { required: t('required'), validate: (v) => v.trim() !== '' || t('required') })}
            className={inputClass(!!errors.entityName)}
          />
          {errors.entityName && <p className="text-red-500 text-xs mt-1">{errors.entityName.message}</p>}
        </div>
        <div>
          <label htmlFor="q-nif" className="block text-sm font-medium text-gray-700 mb-1">{t('nif_label')}</label>
          <input id="q-nif" type="text" inputMode="numeric" maxLength={20} {...register('nif')} className="input" />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        <div>
          <label htmlFor="q-contactName" className="block text-sm font-medium text-gray-700 mb-1">{t('contact_name_label')} *</label>
          <input
            id="q-contactName"
            type="text"
            autoComplete="name"
            maxLength={100}
            {...register('contactName', { required: t('required'), validate: (v) => v.trim() !== '' || t('required') })}
            className={inputClass(!!errors.contactName)}
          />
          {errors.contactName && <p className="text-red-500 text-xs mt-1">{errors.contactName.message}</p>}
        </div>
        <div>
          <label htmlFor="q-email" className="block text-sm font-medium text-gray-700 mb-1">{t('email_label')} *</label>
          <input
            id="q-email"
            type="email"
            autoComplete="email"
            maxLength={254}
            {...register('email', {
              required: t('required'),
              pattern: { value: EMAIL_PATTERN, message: t('email_invalid') },
            })}
            className={inputClass(!!errors.email)}
          />
          {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email.message}</p>}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-5">
        <div>
          <label htmlFor="q-phone" className="block text-sm font-medium text-gray-700 mb-1">{t('phone_label')}</label>
          <input id="q-phone" type="tel" autoComplete="tel" maxLength={30} {...register('phone')} className="input" />
        </div>
        <div>
          <label htmlFor="q-quantity" className="block text-sm font-medium text-gray-700 mb-1">{t('quantity_label')} *</label>
          <input
            id="q-quantity"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_QUANTITY}
            step={1}
            {...register('quantity', {
              required: t('required'),
              validate: (v) => {
                const n = Number(v);
                return (Number.isInteger(n) && n >= 1 && n <= MAX_QUANTITY) || t('quantity_invalid');
              },
            })}
            className={inputClass(!!errors.quantity)}
          />
          {errors.quantity && <p className="text-red-500 text-xs mt-1">{errors.quantity.message}</p>}
        </div>
      </div>

      <div>
        <label htmlFor="q-message" className="block text-sm font-medium text-gray-700 mb-1">{t('message_label')}</label>
        <textarea
          id="q-message"
          rows={5}
          maxLength={3000}
          {...register('message')}
          className="input resize-none"
          placeholder={t('message_placeholder')}
        />
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-gray-200 p-4 cursor-pointer">
        <input type="checkbox" {...register('handDelivery')} className="mt-1 h-4 w-4 accent-brand-green flex-shrink-0" />
        <span>
          <span className="block text-sm font-semibold text-brand-dark">{t('hand_delivery_label')}</span>
          <span className="block text-xs text-gray-500 mt-1">{t('hand_delivery_help')}</span>
        </span>
      </label>

      <p className="text-xs text-gray-500">
        {t.rich('consent', {
          privacy: (chunks) => (
            <Link href="/privacidade" className="underline hover:text-brand-dark">{chunks}</Link>
          ),
        })}
      </p>

      <button type="submit" disabled={isSubmitting} className="btn-green w-full flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
        {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('submitting')}</> : t('submit')}
      </button>
    </form>
  );
}
