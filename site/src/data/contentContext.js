import { createContext, useContext } from "react";
import { content } from "./content";

export const ContentContext = createContext(content);

export function useContent() {
    return useContext(ContentContext);
}
