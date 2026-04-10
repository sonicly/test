import { Volume2, Zap, Award, Palette, Users, Shield } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

const features = [
  {
    icon: Volume2,
    title: "Immersive Sound",
    description: "Experience multi-channel audio with precision engineering for every frequency band.",
    gradient: "from-cyan-500/20 to-blue-500/20",
  },
  {
    icon: Zap,
    title: "Without Hardware",
    description: "Enjoy a theatre-like experience without any extra hardware — everything runs virtually.",
    gradient: "from-yellow-500/20 to-orange-500/20",
  },
  {
    icon: Palette,
    title: "Custom Room Themes",
    description: "Personalize your room with beautiful themes — neon, sunset, forest, ocean and more.",
    gradient: "from-purple-500/20 to-pink-500/20",
  },
  {
    icon: Users,
    title: "Watch Together",
    description: "Synchronized playback lets everyone watch in perfect sync from anywhere in the world.",
    gradient: "from-green-500/20 to-emerald-500/20",
  },
  {
    icon: Shield,
    title: "Secure Storage",
    description: "Your media is stored securely on Google Drive with encrypted access controls.",
    gradient: "from-red-500/20 to-rose-500/20",
  },
  {
    icon: Award,
    title: "Expert Support",
    description: "Professional setup assistance and 24/7 customer support for the perfect experience.",
    gradient: "from-indigo-500/20 to-violet-500/20",
  },
];

const Features = () => {
  return (
    <section className="py-20 px-6 bg-secondary/30 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-px h-full bg-gradient-to-b from-transparent via-primary/10 to-transparent" />
        <div className="absolute top-0 right-1/4 w-px h-full bg-gradient-to-b from-transparent via-primary/10 to-transparent" />
      </div>

      <div className="container mx-auto relative z-10">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-display font-bold mb-4 animate-fade-in">
            Why Choose <span className="text-gradient">CineSphere</span>?
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto animate-fade-in" style={{ animationDelay: "0.1s" }}>
            Premium quality, expert support, and features designed for the ultimate experience
          </p>
        </div>
        
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feature, index) => (
            <Card 
              key={feature.title} 
              className="glass-card hover:border-primary/30 transition-all duration-500 group animate-fade-in hover:-translate-y-2"
              style={{ animationDelay: `${index * 0.1}s` }}
            >
              <CardContent className="p-8">
                <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${feature.gradient} flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300`}>
                  <feature.icon className="w-7 h-7 text-primary" />
                </div>
                <h3 className="text-xl font-display font-semibold mb-3 group-hover:text-primary transition-colors">{feature.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{feature.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Features;
