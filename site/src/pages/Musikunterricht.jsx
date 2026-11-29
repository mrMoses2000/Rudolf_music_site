import { useContent } from "../data/contentContext";
import PageBlocks from "../components/PageBlocks";
import PageHeaderImage from "../components/PageHeaderImage";

const Musikunterricht = () => {
    const { pages } = useContent();
    const page = pages.musikunterricht || {};

    return (
        <div className="min-h-screen pt-32 px-6 md:px-12 pb-24">
            <div className="max-w-5xl mx-auto">
                <PageHeaderImage data={page} />
                {page.title && <h1 className="mb-10 text-3xl font-outfit font-black text-ink md:text-4xl">{page.title}</h1>}
                <PageBlocks className="" />
            </div>
        </div>
    );
};

export default Musikunterricht;
