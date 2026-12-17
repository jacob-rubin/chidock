import { View, type ViewProps } from 'react-native';

export function Card({ children, className, ...props }: ViewProps) {
  return (
    <View {...props} className={`rounded-card bg-fillCard px-[14px] py-[12px] ${className ?? ''}`}>
      {children}
    </View>
  );
}
