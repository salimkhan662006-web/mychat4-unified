import { useInsertionEffect } from "react";

// SEC-2 part 5: a screen's own CSS, active only while that screen is shown. It replaces <style> tags, which the
// site's policy (public/_headers, style-src) no longer allows. The browser takes this sheet from our script, so a
// <style> tag that someone manages to sneak into the page does nothing.
export default function PageStyle({ css }) {
  useInsertionEffect(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    return () => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    };
  }, [css]);
  return null;
}
