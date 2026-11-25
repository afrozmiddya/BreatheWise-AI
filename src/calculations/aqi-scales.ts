import type { AqiScale } from '@/types';

export type AqiSeverityTone =
  | 'good'
  | 'moderate'
  | 'sensitive'
  | 'unhealthy'
  | 'very_unhealthy'
  | 'hazardous'
  | 'unavailable';

export interface AqiClassification {
  scale: AqiScale;
  scaleLabel: string;
  value: number | null;
  category: string;
  tone: AqiSeverityTone;
  guidance: string;
}

/**
 * Classifies an AQI value strictly within its own official standard:
 * - US EPA AQI (0–500+)
 * - European Environment Agency (EEA) AQI (0–100+)
 * - Indian Central Pollution Control Board (CPCB) NAQI (0–500)
 *
 * Never combines or implicitly converts between scales.
 */
export function classifyAqi(value: number | null | undefined, scale: AqiScale): AqiClassification {
  const scaleLabel =
    scale === 'us_aqi'
      ? 'US EPA AQI'
      : scale === 'european_aqi'
        ? 'European EEA AQI'
        : 'Indian CPCB NAQI';

  if (value === null || value === undefined || !Number.isFinite(value) || value < 0) {
    return {
      scale,
      scaleLabel,
      value: null,
      category: 'Unavailable',
      tone: 'unavailable',
      guidance: 'No valid index value is available for this timestamp.',
    };
  }

  // --- Indian CPCB National AQI (0 - 500) ---
  if (scale === 'indian_cpcb') {
    if (value <= 50) {
      return {
        scale,
        scaleLabel,
        value,
        category: 'Good',
        tone: 'good',
        guidance: 'Minimal impact. Air quality is safe for normal daily outdoor activities.',
      };
    }
    if (value <= 100) {
      return {
        scale,
        scaleLabel,
        value,
        category: 'Satisfactory',
        tone: 'moderate',
        guidance: 'Minor breathing discomfort to sensitive people; generally acceptable for most residents.',
      };
    }
    if (value <= 200) {
      return {
        scale,
        scaleLabel,
        value,
        category: 'Moderately Polluted',
        tone: 'sensitive',
        guidance: 'Breathing discomfort to people with asthma, heart diseases, children and the elderly.',
      };
    }
    if (value <= 300) {
      return {
        scale,
        scaleLabel,
        value,
        category: 'Poor',
        tone: 'unhealthy',
        guidance: 'Breathing discomfort to most people on prolonged outdoor exposure. Shift rigorous exercise indoors.',
      };
    }
    if (value <= 400) {
      return {
        scale,
        scaleLabel,
        value,
        category: 'Very Poor',
        tone: 'very_unhealthy',
        guidance: 'Respiratory illness on prolonged exposure. Avoid morning jogging and keep indoor spaces filtered.',
      };
    }
    return {
      scale,
      scaleLabel,
      value,
      category: 'Severe',
      tone: 'hazardous',
      guidance: 'Severe emergency conditions: affects healthy people and seriously impacts vulnerable groups. Stay indoors with air filtration.',
    };
  }

  // --- US EPA AQI (0 - 500+) ---
  if (scale === 'us_aqi') {
    if (value <= 50) {
      return {
        scale,
        scaleLabel,
        value,
        category: 'Good',
        tone: 'good',
        guidance: 'Air quality poses little or no risk under typical conditions.',
      };
    }
    if (value <= 100) {
      return {
        scale,
        scaleLabel,
        value,
        category: 'Moderate',
        tone: 'moderate',
        guidance: 'Acceptable overall; unusually sensitive individuals may monitor symptoms.',
      };
    }
    if (value <= 150) {
      return {
        scale,
        scaleLabel,
        value,
        category: 'Unhealthy for Sensitive Groups',
        tone: 'sensitive',
        guidance: 'Children, elderly residents, and people with respiratory conditions should reduce prolonged outdoor exertion.',
      };
    }
    if (value <= 200) {
      return {
        scale,
        scaleLabel,
        value,
        category: 'Unhealthy',
        tone: 'unhealthy',
        guidance: 'Everyone may begin to experience effects; shift strenuous outdoor activity indoors.',
      };
    }
    if (value <= 300) {
      return {
        scale,
        scaleLabel,
        value,
        category: 'Very Unhealthy',
        tone: 'very_unhealthy',
        guidance: 'Health alert: avoid prolonged outdoor activity and keep indoor air filtered.',
      };
    }
    return {
      scale,
      scaleLabel,
      value,
      category: 'Hazardous',
      tone: 'hazardous',
      guidance: 'Severe pollution conditions: stay indoors with filtration where possible and wear well-fitted N95/FFP2 masks if outdoor travel is unavoidable.',
    };
  }

  // --- European EEA AQI (0 - 100+) ---
  if (value <= 20) {
    return {
      scale,
      scaleLabel,
      value,
      category: 'Good',
      tone: 'good',
      guidance: 'Low pollutant levels under the European EEA index.',
    };
  }
  if (value <= 40) {
    return {
      scale,
      scaleLabel,
      value,
      category: 'Fair',
      tone: 'moderate',
      guidance: 'Generally acceptable air quality; enjoy normal outdoor activities.',
    };
  }
  if (value <= 60) {
    return {
      scale,
      scaleLabel,
      value,
      category: 'Moderate',
      tone: 'sensitive',
      guidance: 'Sensitive groups should consider shortening intense outdoor activity.',
    };
  }
  if (value <= 80) {
    return {
      scale,
      scaleLabel,
      value,
      category: 'Poor',
      tone: 'unhealthy',
      guidance: 'Reduce intense outdoor exertion, especially near traffic corridors.',
    };
  }
  if (value <= 100) {
    return {
      scale,
      scaleLabel,
      value,
      category: 'Very Poor',
      tone: 'very_unhealthy',
      guidance: 'Minimize outdoor exertion and prioritize indoor air filtration.',
    };
  }
  return {
    scale,
    scaleLabel,
    value,
    category: 'Extremely Poor',
    tone: 'hazardous',
    guidance: 'Avoid outdoor exertion; keep windows closed during peak smog hours and filter indoor air.',
  };
}

export function getAqiScaleShortLabel(scale: AqiScale): string {
  switch (scale) {
    case 'us_aqi':
      return 'US AQI';
    case 'european_aqi':
      return 'EU AQI';
    case 'indian_cpcb':
      return 'CPCB AQI';
    default:
      return 'AQI';
  }
}
