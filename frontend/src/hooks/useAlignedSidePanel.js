import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export const ALIGNED_SIDE_PANEL_CLASSES =
  "lg:self-start lg:mt-[var(--aligned-panel-offset,0px)]";

export const computeAlignedSidePanelOffsetTop = ({
  itemTop,
  listTop,
  listHeight,
  panelHeight,
  titleOffset = 0,
}) => {
  const safeListHeight = Math.max(0, Number(listHeight) || 0);
  const safePanelHeight = Math.max(0, Number(panelHeight) || 0);
  const maxOffset = Math.max(0, safeListHeight - safePanelHeight);
  const rawOffset =
    (Number(itemTop) || 0) - (Number(listTop) || 0) - (Number(titleOffset) || 0);
  return Math.round(Math.min(Math.max(0, rawOffset), maxOffset));
};

const useAlignedSidePanel = ({ isVisible, selectedId, layoutDeps = [] }) => {
  const listSectionRef = useRef(null);
  const sidePanelRef = useRef(null);
  const sideTitleRef = useRef(null);
  const itemRefs = useRef(new Map());
  const shouldScrollIntoViewRef = useRef(false);
  const [offsetTop, setOffsetTop] = useState(0);

  const registerItemRef = useCallback((id) => {
    const key = String(id);
    return (el) => {
      if (el) {
        itemRefs.current.set(key, el);
      } else {
        itemRefs.current.delete(key);
      }
    };
  }, []);

  const requestScrollIntoView = useCallback(() => {
    shouldScrollIntoViewRef.current = true;
  }, []);

  const resetAlignment = useCallback(() => {
    setOffsetTop(0);
    shouldScrollIntoViewRef.current = false;
  }, []);

  const syncPosition = useCallback(() => {
    if (!isVisible || !selectedId) {
      setOffsetTop(0);
      return;
    }

    const listSectionEl = listSectionRef.current;
    const sidePanelEl = sidePanelRef.current;
    const selectedItemEl = itemRefs.current.get(String(selectedId));

    if (!listSectionEl || !sidePanelEl || !selectedItemEl) {
      return;
    }

    const listRect = listSectionEl.getBoundingClientRect();
    const itemRect = selectedItemEl.getBoundingClientRect();
    const panelRect = sidePanelEl.getBoundingClientRect();
    const titleEl = sideTitleRef.current;
    const titleOffset = titleEl
      ? titleEl.getBoundingClientRect().top - panelRect.top
      : 0;

    const nextOffset = computeAlignedSidePanelOffsetTop({
      itemTop: itemRect.top,
      listTop: listRect.top,
      listHeight: listRect.height,
      panelHeight: panelRect.height,
      titleOffset,
    });

    setOffsetTop((prev) => (prev === nextOffset ? prev : nextOffset));
  }, [isVisible, selectedId]);

  const layoutDepsKey = layoutDeps.map((dep) => String(dep ?? "")).join("|");

  useIsomorphicLayoutEffect(() => {
    syncPosition();

    if (!isVisible) {
      return undefined;
    }

    let rafId = null;
    if (shouldScrollIntoViewRef.current) {
      shouldScrollIntoViewRef.current = false;
      rafId = window.requestAnimationFrame(() => {
        syncPosition();
        sidePanelRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      });
    }

    window.addEventListener("resize", syncPosition);
    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("resize", syncPosition);
    };
  }, [syncPosition, isVisible, layoutDepsKey]);

  const sidePanelStyle =
    offsetTop > 0 ? { "--aligned-panel-offset": `${offsetTop}px` } : undefined;

  return {
    listSectionRef,
    sidePanelRef,
    sideTitleRef,
    registerItemRef,
    requestScrollIntoView,
    resetAlignment,
    offsetTop,
    sidePanelStyle,
    sidePanelClassName: ALIGNED_SIDE_PANEL_CLASSES,
  };
};

export default useAlignedSidePanel;
