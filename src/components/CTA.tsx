import { Phone, Mail, ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

const CTA = () => {
  return (
    <section className="py-20 px-6 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-primary/[0.03] to-transparent" />
      </div>

      <div className="container mx-auto text-center relative z-10">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/20 bg-primary/5 mb-6 animate-fade-in">
          <Sparkles className="w-3 h-3 text-primary animate-pulse" />
          <span className="text-xs text-primary">Start your journey today</span>
        </div>

        <h2 className="text-3xl md:text-4xl font-display font-bold mb-4 animate-fade-in" style={{ animationDelay: "0.1s" }}>
          Ready to Transform Your <span className="text-gradient">Home Theatre</span>?
        </h2>
        <p className="text-muted-foreground max-w-xl mx-auto mb-10 animate-fade-in" style={{ animationDelay: "0.2s" }}>
          Get in touch with our experts today to discuss your home theatre needs and find the perfect system for your space.
        </p>
        
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-12 animate-fade-in" style={{ animationDelay: "0.3s" }}>
          <Link to="/contact">
            <Button variant="hero" size="lg" className="group">
              Report Complaint & Feedback
              <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
            </Button>
          </Link>
          <Link to="/subscribe">
            <Button variant="heroOutline" size="lg" className="group">
              View Pricing
            </Button>
          </Link>
        </div>
        
        <div className="pt-8 border-t border-border/50 animate-fade-in" style={{ animationDelay: "0.4s" }}>
          <p className="text-muted-foreground mb-4">Or reach us directly:</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
            <a href="tel:+918007702377" className="flex items-center gap-2 text-primary hover:underline hover-scale">
              <Phone className="w-4 h-4" />
              +91 8007702377
            </a>
            <a href="mailto:Sonicly123@Gmail.com" className="flex items-center gap-2 text-primary hover:underline hover-scale">
              <Mail className="w-4 h-4" />
              Sonicly123@Gmail.com
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CTA;
