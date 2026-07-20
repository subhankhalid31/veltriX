import { useEffect } from "react";

export default function usePageTitle(title) {
  useEffect(() => {
    const prev = document.title;
    document.title = `${title} | Case Registry`;
    return () => {
      document.title = prev;
    };
  }, [title]);
}
