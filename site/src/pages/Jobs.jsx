import { motion } from "framer-motion";
import Link from "../components/SiteLink";
import Blocks from "../components/Blocks";
import { useContent } from "../data/contentContext";
import SmartImage from "../components/SmartImage";

const Jobs = () => {
    const content = useContent();
    const data = content.pages?.jobs || {};
    const blocks = data.blocks || [];
    const titleBlockIndex = blocks.findIndex((block) => block.type === "h1");
    const title = titleBlockIndex >= 0 ? blocks[titleBlockIndex].text : data.title || "Stellenangebote";
    const headerImage = data.headerImage || "/images/Stellenangebote.webp";
    const bodyBlocks = blocks.filter((_, index) => index !== titleBlockIndex);

    return (
        <div className="min-h-screen pb-24 text-ink">
            {/* Hero Section */}
            <section className="relative h-[45vh] sm:h-[55vh] md:h-[60vh] flex items-end pb-12 sm:pb-16 px-6 md:px-12 overflow-hidden border-b border-black/10 pt-32">
                <div className="absolute inset-0 z-0">
                    <SmartImage
                        src={headerImage}
                        alt={title}
                        className="block w-full h-full"
                        imgClassName="w-full h-full object-cover opacity-90"
                        loading="eager"
                        fetchPriority="high"
                        sizes="100vw"
                        useSrcSet
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-paper via-paper/40 to-transparent"></div>
                </div>

                <div className="relative z-10 w-full max-w-7xl mx-auto">
                    <motion.h1
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="text-4xl sm:text-6xl md:text-8xl font-outfit font-black text-ink leading-none tracking-tighter uppercase mb-6"
                    >
                        {title}
                    </motion.h1>
                </div>
            </section>

            {/* Content */}
            <div className="px-6 md:px-12 max-w-4xl mx-auto pt-16 sm:pt-24 mb-24">
                <div className="glass p-8 sm:p-10 rounded-3xl border border-black/10 space-y-10 shadow-[0_20px_60px_rgba(199,154,85,0.1)]">
                    <Blocks blocks={bodyBlocks} />
                    <div className="pt-6 border-t border-black/10">
                        <Link
                            to="/contact"
                            state={{ subject: data.signupSubject }}
                            className="inline-flex items-center justify-center px-8 py-4 rounded-full bg-ink text-paper font-black uppercase tracking-widest text-sm hover:bg-gold hover:text-ink transition-colors"
                        >
                            {data.signupLabel}
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Jobs;
