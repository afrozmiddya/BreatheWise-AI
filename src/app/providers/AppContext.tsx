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
  HouseholdProfile,
  LocalStorageConsent,
  SelectedLocation,
} from '@/types';
import {
  clearAllLocalData,
  getDefaultHouseholdProfile,
  readConsent,
  readStoredAqiScale,
  readStoredHousehold,
  readStoredLocation,
  readStoredTheme,
  writeConsent,
  writeStoredAqiScale,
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
      }
    },
    [household, location]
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

  const clearLocalData = useCallback(() => {
    clearAllLocalData();
    setLocationState(null);
    setHouseholdState(getDefaultHouseholdProfile());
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
      setAqiScale,
      clearLocalData,
    }),
    [
      clearLocalData,
      consent,
      household,
      location,
      setAqiScale,
      setLocation,
      setPersistenceConsent,
      setTheme,
      theme,
      toggleTheme,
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
