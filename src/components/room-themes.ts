export interface RoomTheme {
  id: string;
  name: string;
  background: string;
  cardBg: string;
  accent: string;
  borderColor: string;
  textColor: string;
  mutedColor: string;
  requiredPlan: "free" | "basic" | "pro";
}

export const ROOM_THEMES: RoomTheme[] = [
  // ── Free Themes ──
  {
    id: "default",
    name: "Default",
    background: "bg-background",
    cardBg: "bg-card",
    accent: "text-primary",
    borderColor: "border-border",
    textColor: "text-foreground",
    mutedColor: "text-muted-foreground",
    requiredPlan: "free",
  },
  {
    id: "ocean",
    name: "Deep Ocean",
    background: "bg-[hsl(210,45%,7%)]",
    cardBg: "bg-[hsl(210,35%,11%)]",
    accent: "text-[hsl(200,90%,55%)]",
    borderColor: "border-[hsl(210,30%,20%)]",
    textColor: "text-[hsl(200,20%,90%)]",
    mutedColor: "text-[hsl(210,15%,50%)]",
    requiredPlan: "free",
  },
  {
    id: "midnight",
    name: "Midnight",
    background: "bg-[hsl(230,30%,6%)]",
    cardBg: "bg-[hsl(230,25%,10%)]",
    accent: "text-[hsl(220,80%,65%)]",
    borderColor: "border-[hsl(230,20%,18%)]",
    textColor: "text-[hsl(220,15%,88%)]",
    mutedColor: "text-[hsl(230,10%,50%)]",
    requiredPlan: "free",
  },

  // ── Basic Themes ──
  {
    id: "neon",
    name: "Neon Nights",
    background: "bg-[hsl(270,40%,8%)]",
    cardBg: "bg-[hsl(270,30%,12%)]",
    accent: "text-[hsl(280,100%,70%)]",
    borderColor: "border-[hsl(280,60%,30%)]",
    textColor: "text-[hsl(270,20%,90%)]",
    mutedColor: "text-[hsl(270,15%,55%)]",
    requiredPlan: "basic",
  },
  {
    id: "sunset",
    name: "Sunset Glow",
    background: "bg-[hsl(15,35%,8%)]",
    cardBg: "bg-[hsl(15,25%,12%)]",
    accent: "text-[hsl(25,100%,60%)]",
    borderColor: "border-[hsl(25,40%,25%)]",
    textColor: "text-[hsl(30,20%,90%)]",
    mutedColor: "text-[hsl(20,15%,55%)]",
    requiredPlan: "basic",
  },
  {
    id: "forest",
    name: "Forest",
    background: "bg-[hsl(150,30%,7%)]",
    cardBg: "bg-[hsl(150,25%,11%)]",
    accent: "text-[hsl(140,70%,50%)]",
    borderColor: "border-[hsl(140,30%,20%)]",
    textColor: "text-[hsl(140,15%,88%)]",
    mutedColor: "text-[hsl(140,10%,50%)]",
    requiredPlan: "basic",
  },
  {
    id: "ember",
    name: "Ember",
    background: "bg-[hsl(0,35%,7%)]",
    cardBg: "bg-[hsl(0,28%,11%)]",
    accent: "text-[hsl(10,90%,55%)]",
    borderColor: "border-[hsl(0,25%,20%)]",
    textColor: "text-[hsl(10,15%,88%)]",
    mutedColor: "text-[hsl(0,10%,50%)]",
    requiredPlan: "basic",
  },
  {
    id: "arctic",
    name: "Arctic",
    background: "bg-[hsl(195,35%,7%)]",
    cardBg: "bg-[hsl(195,28%,11%)]",
    accent: "text-[hsl(185,80%,60%)]",
    borderColor: "border-[hsl(195,22%,20%)]",
    textColor: "text-[hsl(190,15%,90%)]",
    mutedColor: "text-[hsl(195,10%,50%)]",
    requiredPlan: "basic",
  },

  // ── Pro Themes ──
  {
    id: "rose",
    name: "Rose Gold",
    background: "bg-[hsl(340,25%,8%)]",
    cardBg: "bg-[hsl(340,20%,12%)]",
    accent: "text-[hsl(350,80%,65%)]",
    borderColor: "border-[hsl(340,25%,22%)]",
    textColor: "text-[hsl(340,15%,90%)]",
    mutedColor: "text-[hsl(340,10%,55%)]",
    requiredPlan: "pro",
  },
  {
    id: "aurora",
    name: "Aurora",
    background: "bg-[hsl(260,35%,6%)]",
    cardBg: "bg-[hsl(260,28%,10%)]",
    accent: "text-[hsl(160,90%,55%)]",
    borderColor: "border-[hsl(260,20%,18%)]",
    textColor: "text-[hsl(200,15%,90%)]",
    mutedColor: "text-[hsl(260,10%,50%)]",
    requiredPlan: "pro",
  },
  {
    id: "sakura",
    name: "Sakura",
    background: "bg-[hsl(330,20%,7%)]",
    cardBg: "bg-[hsl(330,18%,11%)]",
    accent: "text-[hsl(330,70%,72%)]",
    borderColor: "border-[hsl(330,15%,20%)]",
    textColor: "text-[hsl(330,10%,90%)]",
    mutedColor: "text-[hsl(330,8%,52%)]",
    requiredPlan: "pro",
  },
  {
    id: "golden",
    name: "Golden Hour",
    background: "bg-[hsl(40,30%,6%)]",
    cardBg: "bg-[hsl(40,25%,10%)]",
    accent: "text-[hsl(45,90%,55%)]",
    borderColor: "border-[hsl(40,20%,18%)]",
    textColor: "text-[hsl(40,15%,90%)]",
    mutedColor: "text-[hsl(40,10%,50%)]",
    requiredPlan: "pro",
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk",
    background: "bg-[hsl(240,40%,5%)]",
    cardBg: "bg-[hsl(240,30%,9%)]",
    accent: "text-[hsl(55,100%,55%)]",
    borderColor: "border-[hsl(240,25%,18%)]",
    textColor: "text-[hsl(55,15%,90%)]",
    mutedColor: "text-[hsl(240,10%,50%)]",
    requiredPlan: "pro",
  },
];

const PLAN_RANK: Record<string, number> = { free: 0, basic: 1, pro: 2 };

export const isThemeUnlocked = (theme: RoomTheme, userPlan: string): boolean => {
  return (PLAN_RANK[userPlan] ?? 0) >= (PLAN_RANK[theme.requiredPlan] ?? 0);
};

export const getThemeById = (id: string): RoomTheme => {
  return ROOM_THEMES.find((t) => t.id === id) || ROOM_THEMES[0];
};
