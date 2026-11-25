import { describe, expect, it } from 'vitest';
import {
  calculateCpcbAqi,
  calculatePollutantSubIndex,
  CPCB_BREAKPOINTS,
} from '../calculations/cpcb-aqi';
import { classifyAqi } from '../calculations/aqi-scales';

describe('Indian CPCB National AQI (NAQI) Calculation Methodology', () => {
  describe('All 8 Official Pollutant Breakpoint Tables', () => {
    it('verifies all 8 official pollutants are registered with valid breakpoint rows', () => {
      const pollutants = [
        'pm10',
        'pm2_5',
        'nitrogen_dioxide',
        'sulphur_dioxide',
        'carbon_monoxide',
        'ozone',
        'ammonia',
        'lead',
      ] as const;

      for (const p of pollutants) {
        const rows = CPCB_BREAKPOINTS[p];
        expect(rows).toBeDefined();
        expect(rows.length).toBe(6);
        expect(rows[0].category).toBe('Good');
        expect(rows[1].category).toBe('Satisfactory');
        expect(rows[2].category).toBe('Moderately Polluted');
        expect(rows[3].category).toBe('Poor');
        expect(rows[4].category).toBe('Very Poor');
        expect(rows[5].category).toBe('Severe');
      }
    });

    it('calculates PM2.5 sub-index correctly across category boundaries', () => {
      // Good (0-30 -> 0-50): 15 ug/m3 -> 25
      const good = calculatePollutantSubIndex('pm2_5', { concentration: 15, validHoursCount: 24 });
      expect(good.valid).toBe(true);
      expect(good.subIndex).toBe(25);
      expect(good.category).toBe('Good');

      // Satisfactory (31-60 -> 51-100): 45 ug/m3 -> approx 75
      const sat = calculatePollutantSubIndex('pm2_5', { concentration: 45, validHoursCount: 24 });
      expect(sat.valid).toBe(true);
      expect(sat.subIndex).toBe(75);
      expect(sat.category).toBe('Satisfactory');

      // Moderately Polluted (61-90 -> 101-200): 75 ug/m3 -> approx 150
      const mod = calculatePollutantSubIndex('pm2_5', { concentration: 75, validHoursCount: 20 });
      expect(mod.valid).toBe(true);
      expect(mod.subIndex).toBe(149);
      expect(mod.category).toBe('Moderately Polluted');

      // Severe (>250 -> 401-500): 300 ug/m3 -> Severe
      const severe = calculatePollutantSubIndex('pm2_5', { concentration: 300, validHoursCount: 24 });
      expect(severe.valid).toBe(true);
      expect(severe.category).toBe('Severe');
      expect(severe.subIndex).toBeGreaterThan(400);
    });

    it('calculates CO 8-hour sub-index correctly', () => {
      // CO is in mg/m3. 1.0 mg/m3 -> 50 (Good boundary)
      const coGood = calculatePollutantSubIndex('carbon_monoxide', { concentration: 1.0, validHoursCount: 8 });
      expect(coGood.valid).toBe(true);
      expect(coGood.subIndex).toBe(50);
      expect(coGood.category).toBe('Good');

      // 1.5 mg/m3 -> approx 73 (Satisfactory)
      const coSat = calculatePollutantSubIndex('carbon_monoxide', { concentration: 1.5, validHoursCount: 8 });
      expect(coSat.valid).toBe(true);
      expect(coSat.subIndex).toBe(73);
      expect(coSat.category).toBe('Satisfactory');
    });

    it('calculates PM10, NO2, SO2, O3, NH3, and Pb accurately', () => {
      const pm10 = calculatePollutantSubIndex('pm10', { concentration: 80, validHoursCount: 24 });
      expect(pm10.valid).toBe(true);
      expect(pm10.category).toBe('Satisfactory');

      const no2 = calculatePollutantSubIndex('nitrogen_dioxide', { concentration: 30, validHoursCount: 24 });
      expect(no2.valid).toBe(true);
      expect(no2.category).toBe('Good');

      const so2 = calculatePollutantSubIndex('sulphur_dioxide', { concentration: 50, validHoursCount: 24 });
      expect(so2.valid).toBe(true);
      expect(so2.category).toBe('Satisfactory');

      const o3 = calculatePollutantSubIndex('ozone', { concentration: 40, validHoursCount: 8 });
      expect(o3.valid).toBe(true);
      expect(o3.category).toBe('Good');

      const nh3 = calculatePollutantSubIndex('ammonia', { concentration: 150, validHoursCount: 24 });
      expect(nh3.valid).toBe(true);
      expect(nh3.category).toBe('Good');

      const pb = calculatePollutantSubIndex('lead', { concentration: 0.8, validHoursCount: 24 });
      expect(pb.valid).toBe(true);
      expect(pb.category).toBe('Satisfactory');
    });
  });

  describe('Temporal Data Integrity & Minimum Hours Requirement', () => {
    it('enforces minimum 16-hour requirement for 24-hour pollutant parameters', () => {
      // 15 hours is insufficient (< 16)
      const res15 = calculatePollutantSubIndex('pm2_5', { concentration: 55, validHoursCount: 15 });
      expect(res15.valid).toBe(false);
      expect(res15.subIndex).toBeNull();
      expect(res15.invalidationReason).toContain('Insufficient data');
      expect(res15.invalidationReason).toContain('16 required');

      // 16 hours is valid
      const res16 = calculatePollutantSubIndex('pm2_5', { concentration: 55, validHoursCount: 16 });
      expect(res16.valid).toBe(true);
      expect(res16.subIndex).not.toBeNull();
    });

    it('enforces minimum 6-hour requirement for 8-hour parameters (CO and O3)', () => {
      const co5 = calculatePollutantSubIndex('carbon_monoxide', { concentration: 1.5, validHoursCount: 5 });
      expect(co5.valid).toBe(false);
      expect(co5.invalidationReason).toContain('6 required');

      const co6 = calculatePollutantSubIndex('carbon_monoxide', { concentration: 1.5, validHoursCount: 6 });
      expect(co6.valid).toBe(true);
    });

    it('rejects single hourly snapshots from claiming official 24-hr CPCB status', () => {
      const snap = calculatePollutantSubIndex('pm2_5', {
        concentration: 85,
        isSingleHourlySnapshot: true,
      });
      expect(snap.valid).toBe(false);
      expect(snap.subIndex).toBeNull();
      expect(snap.invalidationReason).toContain('Single hourly snapshot provided');
    });

    it('handles negative or missing concentrations gracefully', () => {
      const neg = calculatePollutantSubIndex('pm2_5', { concentration: -10 });
      expect(neg.valid).toBe(false);

      const missing = calculatePollutantSubIndex('pm2_5', { concentration: null });
      expect(missing.valid).toBe(false);
    });
  });

  describe('Overall AQI Combination & Strict Minimum Data Rules', () => {
    it('requires at least 3 valid pollutant sub-indices', () => {
      // Only 2 pollutants provided (PM2.5 and PM10)
      const result = calculateCpcbAqi({
        pm2_5: { concentration: 65, validHoursCount: 24 },
        pm10: { concentration: 120, validHoursCount: 24 },
      });

      expect(result.status).toBe('insufficient_data');
      expect(result.aqi).toBeNull();
      expect(result.validPollutantsCount).toBe(2);
      expect(result.reasons[0]).toContain('at least 3 valid pollutant sub-indices required');
    });

    it('requires at least one particulate sub-index (PM2.5 or PM10)', () => {
      // 3 pollutants provided, but no PM2.5 or PM10
      const result = calculateCpcbAqi({
        nitrogen_dioxide: { concentration: 50, validHoursCount: 24 },
        sulphur_dioxide: { concentration: 30, validHoursCount: 24 },
        carbon_monoxide: { concentration: 1.2, validHoursCount: 8 },
      });

      expect(result.status).toBe('insufficient_data');
      expect(result.aqi).toBeNull();
      expect(result.hasParticulate).toBe(false);
      expect(result.reasons[0]).toContain('particulate sub-index (PM2.5 or PM10) is mandatory');
    });

    it('calculates overall AQI using max operator when all criteria are satisfied', () => {
      // 4 valid pollutants with PM2.5 driving the AQI
      const result = calculateCpcbAqi({
        pm2_5: { concentration: 110, validHoursCount: 24 }, // Sub-index ~265 (Poor)
        pm10: { concentration: 90, validHoursCount: 24 },   // Sub-index ~90 (Satisfactory)
        nitrogen_dioxide: { concentration: 35, validHoursCount: 24 }, // Sub-index ~44 (Good)
        carbon_monoxide: { concentration: 1.0, validHoursCount: 8 },  // Sub-index 50 (Good)
      });

      expect(result.status).toBe('valid');
      expect(result.aqi).not.toBeNull();
      expect(result.aqi).toBe(266);
      expect(result.category).toBe('Poor');
      expect(result.dominantPollutant).toBe('pm2_5');
      expect(result.validPollutantsCount).toBe(4);
      expect(result.hasParticulate).toBe(true);
    });

    it('refuses to calculate AQI if pollutants fail 16-hour validity', () => {
      const result = calculateCpcbAqi({
        pm2_5: { concentration: 110, validHoursCount: 12 }, // Fails 16-hr requirement
        pm10: { concentration: 90, validHoursCount: 24 },
        nitrogen_dioxide: { concentration: 35, validHoursCount: 24 },
        carbon_monoxide: { concentration: 1.0, validHoursCount: 8 },
      });

      // valid pollutants count becomes 3 (pm10, no2, co)
      expect(result.status).toBe('valid');
      expect(result.subIndices.pm2_5.valid).toBe(false);
      expect(result.hasParticulate).toBe(true); // pm10 is valid
      expect(result.dominantPollutant).toBe('pm10');
    });
  });

  describe('Indian CPCB Scale Classification in classifyAqi', () => {
    it('classifies CPCB AQI correctly with authentic Indian categories', () => {
      expect(classifyAqi(40, 'indian_cpcb')).toMatchObject({
        category: 'Good',
        tone: 'good',
        scaleLabel: 'Indian CPCB NAQI',
      });

      expect(classifyAqi(80, 'indian_cpcb')).toMatchObject({
        category: 'Satisfactory',
        tone: 'moderate',
      });

      expect(classifyAqi(150, 'indian_cpcb')).toMatchObject({
        category: 'Moderately Polluted',
        tone: 'sensitive',
      });

      expect(classifyAqi(250, 'indian_cpcb')).toMatchObject({
        category: 'Poor',
        tone: 'unhealthy',
      });

      expect(classifyAqi(350, 'indian_cpcb')).toMatchObject({
        category: 'Very Poor',
        tone: 'very_unhealthy',
      });

      expect(classifyAqi(450, 'indian_cpcb')).toMatchObject({
        category: 'Severe',
        tone: 'hazardous',
      });
    });

    it('returns unavailable when value is null or negative', () => {
      expect(classifyAqi(null, 'indian_cpcb')).toMatchObject({
        category: 'Unavailable',
        tone: 'unavailable',
        value: null,
      });

      expect(classifyAqi(-5, 'indian_cpcb')).toMatchObject({
        category: 'Unavailable',
        tone: 'unavailable',
        value: null,
      });
    });
  });
});
