import Navbar from "../components/Home/Navbar";
import Hero from "../components/Home/Hero";
import Features from "../components/Home/Features";
import HowItWorks from "../components/Home/HowItWorks";
import WorkspaceLinks from "../components/Home/WorkspaceLinks";
import Pricing from "../components/Home/Pricing";
import CTA from "../components/Home/CTA";
import Footer from "../components/Home/Footer";

export default function Landing() {
    return (
        <div className="min-h-screen bg-canvas text-ink font-sans">
            <Navbar />
            <Hero />
            <Features />
            <HowItWorks />
            <WorkspaceLinks />
            <Pricing />
            <CTA />
            <Footer />
        </div>
    );
}
