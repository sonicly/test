import { Zap, CreditCard, Play, Tv, Headphones } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

const Hero = () => {
  return (
    <section className="pt-32 pb-20 px-6 relative overflow-hidden">
      {/* Animated background elements */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-20 left-10 w-72 h-72 bg-primary/5 rounded-full blur-3xl animate-float" />
        <div className="absolute bottom-10 right-10 w-96 h-96 bg-primary/3 rounded-full blur-3xl animate-float-delayed" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/[0.02] rounded-full blur-3xl animate-pulse-slow" />
      </div>

      <div className="container mx-auto text-center relative z-10">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-primary/30 bg-primary/5 mb-8 animate-fade-in hover-scale cursor-default">
          <Zap className="w-4 h-4 text-primary animate-pulse" />
          <span className="text-sm text-primary">Premium Home Theatre Solutions</span>
        </div>
        
        <h1 className="text-4xl md:text-6xl lg:text-7xl font-display font-bold mb-6 animate-fade-in" style={{ animationDelay: "0.1s" }}>
          Experience Cinema
          <br />
          <span className="text-gradient animate-shimmer bg-[length:200%_100%]">Like Never Before</span>
        </h1>
        
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-10 animate-fade-in" style={{ animationDelay: "0.2s" }}>
          Immerse yourself in a shared virtual home-theatre experience with synchronized playback, 
          surround-style audio controls, and seamless casting — letting everyone enjoy premium sound 
          and crystal-clear visuals together from anywhere.
        </p>
        
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-fade-in" style={{ animationDelay: "0.3s" }}>
          <Link to="/auth">
            <Button variant="hero" size="lg" className="group relative overflow-hidden">
              <span className="relative z-10 flex items-center gap-2">
                <Play className="w-4 h-4 group-hover:scale-110 transition-transform" />
                Get Started Free
              </span>
            </Button>
          </Link>
          <Link to="/subscribe">
            <Button variant="heroOutline" size="lg" className="group">
              <CreditCard className="w-4 h-4 mr-2 group-hover:rotate-12 transition-transform" />
              Explore Plans
            </Button>
          </Link>
        </div>

        {/* Floating icons */}
        <div className="relative mt-16 mb-4">
          <div className="flex justify-center gap-8 md:gap-16">
            <div className="flex flex-col items-center gap-2 animate-fade-in hover-scale" style={{ animationDelay: "0.5s" }}>
              <div className="w-14 h-14 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center animate-float">
                <Tv className="w-7 h-7 text-primary" />
              </div>
              <span className="text-xs text-muted-foreground">4K Streaming</span>
            </div>
            <div className="flex flex-col items-center gap-2 animate-fade-in hover-scale" style={{ animationDelay: "0.6s" }}>
              <div className="w-14 h-14 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center animate-float-delayed">
                <Headphones className="w-7 h-7 text-primary" />
              </div>
              <span className="text-xs text-muted-foreground">Surround Sound</span>
            </div>
            <div className="flex flex-col items-center gap-2 animate-fade-in hover-scale" style={{ animationDelay: "0.7s" }}>
              <div className="w-14 h-14 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center animate-float">
                <Play className="w-7 h-7 text-primary" />
              </div>
              <span className="text-xs text-muted-foreground">Sync Playback</span>
            </div>
          </div>
        </div>
        
        {/* Stats */}
        <div className="mt-12 pt-10 border-t border-border/50 grid grid-cols-3 gap-8 max-w-2xl mx-auto animate-fade-in" style={{ animationDelay: "0.4s" }}>
          <div className="group hover-scale cursor-default">
            <div className="text-3xl md:text-4xl font-display font-bold text-primary group-hover:scale-110 transition-transform">3</div>
            <div className="text-sm text-muted-foreground mt-1">Storage Plans</div>
          </div>
          <div className="group hover-scale cursor-default">
            <div className="text-3xl md:text-4xl font-display font-bold text-primary group-hover:scale-110 transition-transform">1000+</div>
            <div className="text-sm text-muted-foreground mt-1">Happy Customers</div>
          </div>
          <div className="group hover-scale cursor-default">
            <div className="text-3xl md:text-4xl font-display font-bold text-primary group-hover:scale-110 transition-transform">24/7</div>
            <div className="text-sm text-muted-foreground mt-1">Expert Support</div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
