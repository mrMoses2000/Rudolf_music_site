import { useLocation } from "react-router-dom";
import { useContent } from "../data/contentContext";
import Blocks from "./Blocks";

const aliases = {
    "/start": "/",
    "/angebot": "/offer",
    "/offer/gesangunterricht": "/offer/gesang",
};

export default function PageBlocks({ className = "max-w-5xl mx-auto px-6 pt-10 pb-24" }) {
    const { pathname } = useLocation();
    const { cmsPages } = useContent();
    const path = pathname.toLowerCase().replace(/\/+$/, "") || "/";
    const blocks = cmsPages?.[aliases[path] || path];
    if (!Array.isArray(blocks) || !blocks.length) return null;

    return <Blocks blocks={blocks} className={className} />;
}
