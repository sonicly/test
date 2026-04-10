import { Palette, Lock, Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROOM_THEMES, RoomTheme, isThemeUnlocked } from "./room-themes";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";

interface RoomThemePickerProps {
  currentThemeId: string;
  onSelectTheme: (theme: RoomTheme) => void;
  userPlan?: string;
}

const planLabel: Record<string, string> = {
  basic: "Basic+",
  pro: "Pro",
};

const RoomThemePicker = ({ currentThemeId, onSelectTheme, userPlan = "free" }: RoomThemePickerProps) => {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="heroOutline" size="sm">
          <Palette className="w-4 h-4 mr-2" />
          Theme
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <Palette className="w-5 h-5 text-primary" />
            Room Themes
          </DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3 mt-4">
          {ROOM_THEMES.map((theme) => {
            const unlocked = isThemeUnlocked(theme, userPlan);
            const isActive = theme.id === currentThemeId;

            return (
              <button
                key={theme.id}
                onClick={() => unlocked && onSelectTheme(theme)}
                disabled={!unlocked}
                className={`relative p-3 rounded-xl border-2 transition-all duration-200 text-left ${
                  isActive
                    ? "border-primary glow-primary"
                    : !unlocked
                    ? "border-border/30 opacity-60 cursor-not-allowed"
                    : "border-border/50 hover:border-primary/50"
                }`}
              >
                {/* Theme preview */}
                <div className={`w-full h-12 rounded-lg mb-2 ${theme.background} border ${theme.borderColor}`}>
                  <div className={`w-3/4 h-4 rounded mt-2 ml-2 ${theme.cardBg}`} />
                  <div className={`w-1/2 h-2 rounded mt-1 ml-2 ${theme.cardBg}`} />
                </div>
                <span className="text-sm font-medium text-foreground">{theme.name}</span>
                {!unlocked && (
                  <div className="absolute top-2 right-2 flex items-center gap-1">
                    <Badge variant="outline" className="text-[10px] px-1 py-0 border-muted-foreground/40">
                      {planLabel[theme.requiredPlan] || theme.requiredPlan}
                    </Badge>
                    <Lock className="w-3 h-3 text-muted-foreground" />
                  </div>
                )}
                {isActive && (
                  <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary" />
                )}
              </button>
            );
          })}
        </div>
        {userPlan === "free" && (
          <p className="text-xs text-muted-foreground text-center mt-2">
            Upgrade to Basic or Pro to unlock more themes →
          </p>
        )}
        {userPlan === "basic" && (
          <p className="text-xs text-muted-foreground text-center mt-2">
            Upgrade to Pro to unlock all premium themes →
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RoomThemePicker;
