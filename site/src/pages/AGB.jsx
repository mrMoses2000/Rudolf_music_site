import Blocks from "../components/Blocks";
import { useContent } from "../data/contentContext";
import PageHeaderImage from "../components/PageHeaderImage";

const AGB = () => {
    const content = useContent();
    return (
        <div className="min-h-screen pt-32 px-6 md:px-12 pb-24">
            <div className="max-w-5xl mx-auto space-y-12">
                <PageHeaderImage data={content.legal.agb} />
                <Blocks blocks={content.legal.agb.blocks} />
            </div>
        </div>
    );
};

export default AGB;
