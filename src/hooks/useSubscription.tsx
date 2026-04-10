import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface SubscriptionInfo {
  plan: string;
  storage_gb: number;
  subscribed: boolean;
  loading: boolean;
}

export const useSubscription = () => {
  const { user, session } = useAuth();
  const [info, setInfo] = useState<SubscriptionInfo>({
    plan: "free",
    storage_gb: 2,
    subscribed: false,
    loading: true,
  });

  const fetchPlan = useCallback(async () => {
    if (!user || !session?.access_token) {
      setInfo((prev) => ({ ...prev, loading: false }));
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("check-subscription", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });

      if (!error && data) {
        setInfo({
          plan: data.plan || "free",
          storage_gb: data.storage_gb ?? 2,
          subscribed: !!data.subscribed,
          loading: false,
        });
      } else {
        // Fallback: read from user_storage table
        const { data: storageData } = await supabase
          .from("user_storage")
          .select("storage_plan, storage_limit_gb")
          .eq("user_id", user.id)
          .maybeSingle();

        setInfo({
          plan: storageData?.storage_plan || "free",
          storage_gb: Number(storageData?.storage_limit_gb) || 2,
          subscribed: storageData?.storage_plan !== "free",
          loading: false,
        });
      }
    } catch {
      setInfo((prev) => ({ ...prev, loading: false }));
    }
  }, [user, session?.access_token]);

  useEffect(() => {
    fetchPlan();
  }, [fetchPlan]);

  return { ...info, refetch: fetchPlan };
};
