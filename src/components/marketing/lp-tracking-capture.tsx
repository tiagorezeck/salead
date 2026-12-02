"use client";

import { useEffect } from 'react';
import { resolvePathTracking } from '@/lib/lp-short-links';

export function LPTrackingCapture({ lpSlug }: { lpSlug?: string } = {}) {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const trackingData: Record<string, string> = {};

    const keys = [
      'src', 'cmp', 'mid',
      'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'
    ];

    let hasData = false;
    keys.forEach(key => {
      const val = params.get(key);
      if (val) {
        trackingData[key] = val;
        hasData = true;
      }
    });

    if (trackingData.cmp && !trackingData.utm_campaign) {
      trackingData.utm_campaign = trackingData.cmp;
    }
    if (trackingData.mid && !trackingData.utm_medium) {
      trackingData.utm_medium = trackingData.mid;
    }

    if (!trackingData.src && !trackingData.utm_source) {
      const pathTrack = resolvePathTracking(window.location.pathname, lpSlug);
      if (pathTrack.channelDef) {
        trackingData.src = pathTrack.channelDef.slug;
        trackingData.utm_source = pathTrack.channelDef.utmSource;
        trackingData.utm_medium = pathTrack.channelDef.utmMedium;
        trackingData.source_label = pathTrack.channelDef.label;
        hasData = true;
      }
    }

    if (hasData) {
      sessionStorage.setItem('comet_lp_tracking', JSON.stringify({
        ...trackingData,
        capturedAt: new Date().toISOString(),
        referrer: document.referrer
      }));
    }
  }, [lpSlug]);

  return null;
}

export function getStoredTracking() {
  if (typeof window === 'undefined') return null;
  try {
    const saved = sessionStorage.getItem('comet_lp_tracking');
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}