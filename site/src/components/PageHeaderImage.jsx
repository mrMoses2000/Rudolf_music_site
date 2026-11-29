import SmartImage from "./SmartImage";

export default function PageHeaderImage({ data }) {
    return (
        <SmartImage
            src={data.headerImage}
            alt={data.headerAlt || data.title}
            className="mb-10 block w-full overflow-hidden rounded-3xl border border-black/10"
            imgClassName="aspect-[16/7] w-full object-cover"
            sizes="(min-width: 1024px) 960px, 100vw"
            useSrcSet
        />
    );
}
