import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  AqiScale,
  FamilyAlert,
  FamilyHouseholdProfile,
  HouseholdProfile,
  LocalStorageConsent,
  SelectedLocation,
} from '@/types';
import {
  clearAllLocalData,
  clearStoredFamilyAlerts,
  clearStoredFamilyProfile,
  getDefaultFamilyHouseholdProfile,
  getDefaultHouseholdProfile,
  readConsent,
  readStoredAqiScale,
  readStoredFamilyAlerts,
  readStoredFamilyProfile,
  readStoredHousehold,
  readStoredLocation,
  readStoredTheme,
  writeConsent,
  writeStoredAqiScale,
  writeStoredFamilyAlerts,
  writeStoredFamilyProfile,
  writeStoredHousehold,
  writeStoredLocation,
  writeStoredTheme,
  type ThemeMode,
} from '@/lib/storage';

interface AppContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  consent: LocalStorageConsent;
  setPersistenceConsent: (enabled: boolean) => void;
  location: SelectedLocation | null;
  setLocation: (loc: SelectedLocation | null) => void;
  household: HouseholdProfile;
  updateHousehold: (updater: (prev: HouseholdProfile) => HouseholdProfile) => void;
  familyProfile: FamilyHouseholdProfile;
  updateFamilyProfile: (updater: (prev: FamilyHouseholdProfile) => FamilyHouseholdProfile) => void;
  familyAlerts: FamilyAlert[];
  updateFamilyAlerts: (updater: (prev: FamilyAlert[]) => FamilyAlert[]) => void;
  deleteFamilyData: () => void;
  setAqiScale: (scale: AqiScale) => void;
  clearLocalData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => readStoredTheme());
  const [consent, setConsentState] = useState<LocalStorageConsent>(() => readConsent());
  const [location, setLocationState] = useState<SelectedLocation | null>(() =>
    readStoredLocation()
  );
  const [household, setHouseholdState] = useState<HouseholdProfile>(() => {
    const stored = readStoredHousehold();
    if (stored) return stored;
    return {
      ...getDefaultHouseholdProfile(),
      preferredAqiScale: readStoredAqiScale(),
    };
  });
  const [familyProfile, setFamilyProfileState] = useState<FamilyHouseholdProfile>(
    () => readStoredFamilyProfile() ?? getDefaultFamilyHouseholdProfile()
  );
  const [familyAlerts, setFamilyAlertsState] = useState<FamilyAlert[]>(() =>
    readStoredFamilyAlerts()
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    writeStoredTheme(theme);
  }, [theme]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setPersistenceConsent = useCallback(
    (enabled: boolean) => {
      const next = writeConsent(enabled);
      setConsentState(next);
      if (enabled) {
        writeStoredLocation(location);
        writeStoredHousehold(household);
        if (familyProfile.updatedAt !== null || familyProfile.members.length > 0) {
          writeStoredFamilyProfile(familyProfile);
        }
        if (familyAlerts.length > 0) {
          writeStoredFamilyAlerts(familyAlerts);
        }
      }
    },
    [familyAlerts, familyProfile, household, location]
  );

  const setLocation = useCallback((loc: SelectedLocation | null) => {
    setLocationState(loc);
    writeStoredLocation(loc);
  }, []);

  const updateHousehold = useCallback(
    (updater: (prev: HouseholdProfile) => HouseholdProfile) => {
      setHouseholdState((prev) => {
        const next = updater(prev);
        writeStoredHousehold(next);
        return next;
      });
    },
    []
  );

  const setAqiScale = useCallback(
    (scale: AqiScale) => {
      writeStoredAqiScale(scale);
      updateHousehold((prev) => ({ ...prev, preferredAqiScale: scale }));
    },
    [updateHousehold]
  );

  const updateFamilyProfile = useCallback(
    (updater: (prev: FamilyHouseholdProfile) => FamilyHouseholdProfile) => {
      setFamilyProfileState((prev) => {
        const next = updater(prev);
        writeStoredFamilyProfile(next);
        return next;
      });
    },
    []
  );

  const updateFamilyAlerts = useCallback(
    (updater: (prev: FamilyAlert[]) => FamilyAlert[]) => {
      setFamilyAlertsState((prev) => {
        const next = updater(prev);
        writeStoredFamilyAlerts(next);
        return next;
      });
    },
    []
  );

  const deleteFamilyData = useCallback(() => {
    clearStoredFamilyProfile();
    clearStoredFamilyAlerts();
    setFamilyProfileState(getDefaultFamilyHouseholdProfile());
    setFamilyAlertsState([]);
  }, []);

  const clearLocalData = useCallback(() => {
    clearAllLocalData();
    setLocationState(null);
    setHouseholdState(getDefaultHouseholdProfile());
    setFamilyProfileState(getDefaultFamilyHouseholdProfile());
    setFamilyAlertsState([]);
    setConsentState({ persistenceEnabled: false, consentedAt: null });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      theme,
      toggleTheme,
      setTheme,
      consent,
      setPersistenceConsent,
      location,
      setLocation,
      household,
      updateHousehold,
      familyProfile,
      updateFamilyProfile,
      familyAlerts,
      updateFamilyAlerts,
      deleteFamilyData,
      setAqiScale,
      clearLocalData,
    }),
    [
      clearLocalData,
      consent,
      deleteFamilyData,
      familyAlerts,
      familyProfile,
      household,
      location,
      setAqiScale,
      setLocation,
      setPersistenceConsent,
      setTheme,
      theme,
      toggleTheme,
      updateFamilyAlerts,
      updateFamilyProfile,
      updateHousehold,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}
