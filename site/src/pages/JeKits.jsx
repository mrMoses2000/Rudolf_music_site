import { useContent } from "../data/contentContext";
import Blocks from "../components/Blocks";
import SmartImage from "../components/SmartImage";
import { motion } from "framer-motion";

const JeKits = () => {
    const content = useContent();
    const data = content.pages.jekits;
    const images = data.images || [];
    const isSingleImage = images.length === 1;
    const logos = data.logos || [];

    return (
        <div className="min-h-screen pb-24 text-ink">
            {/* Hero Section */}
            <section className="relative h-[45vh] sm:h-[55vh] md:h-[60vh] flex items-end pb-12 sm:pb-16 px-6 md:px-12 overflow-hidden border-b border-black/10 pt-32">
                <div className="absolute inset-0 z-0">
                    <SmartImage
                        src={data.headerImage}
                        alt={data.title}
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
                        {data.title}
                    </motion.h1>
                </div>
            </section>

            {/* Content */}
            <div className="px-6 md:px-12 max-w-5xl mx-auto pt-16 sm:pt-24 space-y-16 cv-auto">
                {logos.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-6">
                        {logos.map((logo, index) => (
                            <div key={index} className="h-16 sm:h-20">
                                <SmartImage
                                    src={logo.src}
                                    alt={logo.alt || "JeKits Logo"}
                                    className="block h-full w-auto"
                                    imgClassName="h-full w-auto object-contain"
                                    loading="lazy"
                                    decoding="async"
                                />
                            </div>
                        ))}
                    </div>
                )}
                <Blocks blocks={data.blocks} />
            </div>

            {isSingleImage && (
                <section className="relative h-[40vh] sm:h-[50vh] mt-16 overflow-hidden border-t border-black/10">
                    <SmartImage
                        src={images[0].src}
                        alt={images[0].alt || "JeKits"}
                        className="absolute inset-0"
                        imgClassName="w-full h-full object-cover"
                        loading="lazy"
                        decoding="async"
                        sizes="100vw"
                        useSrcSet
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-paper via-paper/40 to-transparent"></div>
                </section>
            )}

            {!isSingleImage && images.length > 0 && (
                <div className="px-6 md:px-12 max-w-6xl mx-auto pt-12">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        {images.map((image, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, scale: 0.9 }}
                                whileInView={{ opacity: 1, scale: 1 }}
                                viewport={{ once: true }}
                                transition={{ delay: i * 0.1 }}
                                className="rounded-3xl overflow-hidden border border-black/10 shadow-lg aspect-[4/3]"
                            >
                                <SmartImage
                                    src={image.src}
                                    alt={image.alt || "JeKits"}
                                    className="block w-full h-full"
                                    imgClassName="w-full h-full object-cover"
                                    loading="lazy"
                                    decoding="async"
                                    sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                                    useSrcSet
                                />
                            </motion.div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default JeKits;
