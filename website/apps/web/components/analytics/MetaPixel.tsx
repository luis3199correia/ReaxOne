'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { CONSENT_CHANGED_EVENT, ConsentChoice } from '@/lib/analytics';
import { META_PIXEL_ID, revokeMetaPixel, trackPixel } from '@/lib/metaPixel';

/** PageView em cada página (também nas navegações do lado do cliente) e reação ao consentimento. */
export default function MetaPixel() {
  const pathname = usePathname();

  useEffect(() => {
    trackPixel('PageView');
  }, [pathname]);

  useEffect(() => {
    if (!META_PIXEL_ID) return;
    function onConsent(e: Event) {
      const choice = (e as CustomEvent<ConsentChoice>).detail;
      if (choice?.ads) trackPixel('PageView');
      else revokeMetaPixel();
    }
    window.addEventListener(CONSENT_CHANGED_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, onConsent);
  }, []);

  return null;
}
