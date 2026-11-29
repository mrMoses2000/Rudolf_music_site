import { getAvifSrcSet, getWebpSrcSet } from "../utils/imageVariants";
import { mediaUrl } from "../utils/contentUrls";

const getDerivedWebp = (src) => {
    if (!src?.startsWith("/images/")) return undefined;
    if (!/\.(png|jpe?g)$/i.test(src)) return undefined;
    return src.replace(/\.(png|jpe?g)$/i, ".webp");
};

const SmartImage = ({
    src,
    alt = "",
    className,
    imgClassName,
    avifSrcSet,
    webpSrc,
    webpSrcSet,
    srcSet,
    sizes,
    loading,
    decoding = "async",
    fetchPriority,
    useSrcSet = false
}) => {
    const safeSrc = mediaUrl(src);
    if (!safeSrc) return null;

    const resolvedAvifSrcSet = avifSrcSet || (useSrcSet ? getAvifSrcSet(safeSrc) : undefined);
    const resolvedWebpSrcSet = webpSrcSet || (useSrcSet ? getWebpSrcSet(safeSrc) : undefined);
    const resolvedWebpSrc = webpSrc || getDerivedWebp(safeSrc);
    const webpSource = resolvedWebpSrcSet || resolvedWebpSrc;

    return (
        <picture className={className}>
            {resolvedAvifSrcSet && (
                <source
                    type="image/avif"
                    srcSet={resolvedAvifSrcSet}
                    sizes={sizes}
                />
            )}
            {webpSource && (
                <source
                    type="image/webp"
                    srcSet={webpSource}
                    sizes={resolvedWebpSrcSet ? sizes : undefined}
                />
            )}
            {srcSet && <source srcSet={srcSet} sizes={sizes} />}
            <img
                src={safeSrc}
                alt={alt}
                className={imgClassName}
                loading={loading}
                decoding={decoding}
                fetchPriority={fetchPriority}
            />
        </picture>
    );
};

export default SmartImage;
