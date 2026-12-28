import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import React from 'react';

type SymbolNames = Exclude<SymbolViewProps['name'], string>;
export type IconName = NonNullable<SymbolNames['android']>;

interface IconProps {
  name: IconName;
  color: string;
  size?: number;
}

/** Material Symbol from the font bundled with the app, so it works offline. */
export function Icon({ name, color, size = 22 }: IconProps) {
  return <SymbolView name={{ android: name, web: name }} tintColor={color} size={size} />;
}
