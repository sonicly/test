import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { RoomTheme, getThemeById, isThemeUnlocked, ROOM_THEMES } from "@/components/room-themes";

interface RoomThemeContextType {
  theme: RoomTheme;
  setTheme: (theme: RoomTheme) => void;
  userPlan: string;
}

const RoomThemeContext = createContext<RoomThemeContextType | undefined>(undefined);

export const RoomThemeProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const { plan: userPlan } = useSubscription();
  const [theme, setThemeState] = useState<RoomTheme>(getThemeById("default"));

  // Load saved theme from profile on mount / user change
  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const { data } = await supabase
        .from("profiles")
        .select("selected_theme")
        .eq("user_id", user.id)
        .maybeSingle();
      if (data?.selected_theme) {
        const saved = getThemeById(data.selected_theme);
        // Only apply if unlocked on current plan
        if (isThemeUnlocked(saved, userPlan)) {
          setThemeState(saved);
        }
      }
    };
    load();
  }, [user, userPlan]);

  // When plan changes, validate current theme is still unlocked
  useEffect(() => {
    if (!isThemeUnlocked(theme, userPlan)) {
      setThemeState(getThemeById("default"));
    }
  }, [userPlan, theme]);

  const setTheme = useCallback(
    (newTheme: RoomTheme) => {
      if (!isThemeUnlocked(newTheme, userPlan)) return;
      setThemeState(newTheme);
      // Persist to Supabase
      if (user) {
        supabase
          .from("profiles")
          .update({ selected_theme: newTheme.id })
          .eq("user_id", user.id)
          .then(() => {});
      }
    },
    [user, userPlan]
  );

  return (
    <RoomThemeContext.Provider value={{ theme, setTheme, userPlan }}>
      {children}
    </RoomThemeContext.Provider>
  );
};

export const useRoomTheme = () => {
  const ctx = useContext(RoomThemeContext);
  if (!ctx) throw new Error("useRoomTheme must be used within RoomThemeProvider");
  return ctx;
};
