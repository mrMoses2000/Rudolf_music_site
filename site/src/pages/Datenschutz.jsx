import Blocks from "../components/Blocks";
import { useContent } from "../data/contentContext";
import PageHeaderImage from "../components/PageHeaderImage";

const Datenschutz = () => {
    const content = useContent();
    return (
        <div className="min-h-screen pt-32 px-6 md:px-12 pb-24">
            <div className="max-w-5xl mx-auto space-y-12">
                <PageHeaderImage data={content.legal.datenschutz} />
                <Blocks blocks={content.legal.datenschutz.blocks} />
            </div>
        </div>
    );
};

export default Datenschutz;
