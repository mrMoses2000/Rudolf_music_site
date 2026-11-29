import { createSearchParams, Link, parsePath, useLocation } from "react-router-dom";

export default function SiteLink({ to, ...props }) {
    const location = useLocation();
    if (new URLSearchParams(location.search).get("cms-preview") !== "1") {
        return <Link to={to} {...props} />;
    }

    const target = typeof to === "string" ? parsePath(to) : to;
    const search = createSearchParams(target.search);
    search.set("cms-preview", "1");
    return <Link to={{ ...target, search: `?${search}` }} {...props} />;
}
