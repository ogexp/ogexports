import React, { createContext, useContext, useMemo } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, NativeTouchEvent } from 'react-native';

type TabBarBehavior = {
  visible: boolean;
  reveal: () => void;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onScrollSettled: () => void;
};

type TabBarScrollBehavior = Omit<TabBarBehavior, 'visible'> & {
  onTouchStart: (event: NativeSyntheticEvent<NativeTouchEvent>) => void;
  onTouchEnd: (event: NativeSyntheticEvent<NativeTouchEvent>) => void;
  onTouchCancel: () => void;
  onScrollBeginDrag: () => void;
};
const idleScrollBehavior: TabBarScrollBehavior = {
  reveal: () => undefined,
  onScroll: () => undefined,
  onScrollSettled: () => undefined,
  onTouchStart: () => undefined,
  onTouchEnd: () => undefined,
  onTouchCancel: () => undefined,
  onScrollBeginDrag: () => undefined,
};
const TabBarVisibilityContext = createContext(true);
const TabBarScrollContext = createContext<TabBarScrollBehavior>(idleScrollBehavior);

export function TabBarBehaviorProvider({ children }: { children: React.ReactNode }) {
  return (
    <TabBarScrollContext.Provider value={idleScrollBehavior}>
      <TabBarVisibilityContext.Provider value={true}>{children}</TabBarVisibilityContext.Provider>
    </TabBarScrollContext.Provider>
  );
}

export function useTabBarBehavior(): TabBarBehavior {
  const visible = useContext(TabBarVisibilityContext);
  const actions = useTabBarScrollBehavior();
  return useMemo(() => ({ visible, ...actions }), [visible, actions]);
}

/** Screens need stable handlers, not a re-render when the tab bar animates. */
export function useTabBarScrollBehavior(): TabBarScrollBehavior {
  return useContext(TabBarScrollContext);
}
