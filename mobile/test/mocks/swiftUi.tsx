import {
  Children,
  isValidElement,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Pressable, Text as NativeText, TextInput, View, type ViewProps } from 'react-native';

// SwiftUI does not run under Jest. These stand-ins keep the names, values, and events that
// VoiceOver and the app see, so tests can press and type as usual.

interface Modifier {
  name: string;
  args: unknown[];
}

interface Modified {
  modifiers?: Modifier[];
}

const argument = <T,>(modifiers: Modifier[] | undefined, name: string): T | undefined =>
  modifiers?.find((modifier) => modifier.name === name)?.args[0] as T | undefined;

const accessibility = (modifiers: Modifier[] | undefined) => {
  const value = argument<string>(modifiers, 'accessibilityValue');
  return {
    accessibilityLabel: argument<string>(modifiers, 'accessibilityLabel'),
    accessibilityValue: value === undefined ? undefined : { text: value },
  };
};

export const modifiersMock = new Proxy(
  { shapes: new Proxy({}, { get: (_target, shape) => () => shape }) } as Record<string, unknown>,
  {
    get: (target, name: string) =>
      name === '__esModule' ? true : (target[name] ?? ((...args: unknown[]) => ({ name, args }))),
  },
);

function Container({ children }: PropsWithChildren) {
  return <View>{children}</View>;
}

export const HStack = Container;
export const VStack = Container;
export const Form = Container;
export const List = Container;
export const SwipeActions = Object.assign(Container, { Actions: Container });
export const Spacer = () => null;
export function Image({ systemName }: { systemName: string }) {
  return <View testID={`symbol-${systemName}`} />;
}

export function Host({ children, style }: Pick<ViewProps, 'children' | 'style'>) {
  return <View style={style}>{children}</View>;
}

export function Text({ children, modifiers }: PropsWithChildren<Modified>) {
  const maxWidth = argument<{ maxWidth?: number }>(modifiers, 'frame')?.maxWidth;
  return (
    <NativeText
      style={{ maxWidth }}
      numberOfLines={argument<number>(modifiers, 'lineLimit')}
      minimumFontScale={argument<number>(modifiers, 'minimumScaleFactor')}
    >
      {children}
    </NativeText>
  );
}

export function Section({
  title,
  footer,
  children,
}: PropsWithChildren<{ title?: string; footer?: ReactNode }>) {
  return (
    <View>
      {title ? <NativeText accessibilityRole="header">{title}</NativeText> : null}
      {children}
      {footer}
    </View>
  );
}

export function LabeledContent({ label, children }: PropsWithChildren<{ label: string }>) {
  return (
    <View>
      <NativeText>{label}</NativeText>
      {children}
    </View>
  );
}

export function Button({
  label,
  systemImage,
  onPress,
  modifiers,
  children,
}: PropsWithChildren<Modified & { label?: string; systemImage?: string; onPress?: () => void }>) {
  const disabled = argument<boolean>(modifiers, 'disabled') ?? false;
  const selected = argument<string[]>(modifiers, 'accessibilityAddTraits')?.includes('isSelected');
  return (
    <Pressable
      {...accessibility(modifiers)}
      {...{
        buttonStyle: argument<string>(modifiers, 'buttonStyle'),
        tint: argument<string>(modifiers, 'tint'),
      }}
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
    >
      {systemImage ? <Image systemName={systemImage} /> : null}
      {label ? <NativeText>{label}</NativeText> : children}
    </Pressable>
  );
}

interface StepperProps extends Modified {
  label: string;
  value: number;
  min: number;
  max: number;
  onValueChange: (value: number) => void;
}

export function Stepper({ label, value, min, max, modifiers, onValueChange }: StepperProps) {
  const button = (verb: string, next: number) => {
    const disabled = next < min || next > max;
    return (
      <Pressable
        {...accessibility(modifiers)}
        accessibilityRole="button"
        accessibilityLabel={`${verb} ${label}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => onValueChange(next)}
      />
    );
  };
  return (
    <View>
      {button('Decrease', value - 1)}
      {button('Increase', value + 1)}
    </View>
  );
}

interface PickerProps extends Modified {
  label: string;
  selection: string;
  onSelectionChange: (selection: string) => void;
}

export function Picker({
  label,
  selection,
  onSelectionChange,
  children,
}: PropsWithChildren<PickerProps>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      {Children.toArray(children)
        .filter((child): child is ReactElement<Modified> => isValidElement(child))
        .map((option) => {
          const tag = argument<string>(option.props.modifiers, 'tag') ?? '';
          return (
            <Pressable
              key={tag}
              accessibilityRole="radio"
              accessibilityState={{ checked: tag === selection }}
              onPress={() => onSelectionChange(tag)}
            >
              {option}
            </Pressable>
          );
        })}
    </View>
  );
}

interface TextState {
  get: () => string;
  set: (value: string) => void;
  subscribe: (listener: () => void) => () => void;
}

export function useNativeState(initial: string): TextState {
  const [state] = useState<TextState>(() => {
    let current = initial;
    const listeners = new Set<() => void>();
    return {
      get: () => current,
      set: (value) => {
        current = value;
        listeners.forEach((listener) => listener());
      },
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
  });
  return state;
}

interface TextFieldProps extends Modified {
  text: TextState;
  placeholder?: string;
  onTextChange?: (text: string) => void;
  onFocusChange?: (focused: boolean) => void;
}

export function TextField({
  text,
  placeholder,
  modifiers,
  onTextChange,
  onFocusChange,
}: TextFieldProps) {
  const value = useSyncExternalStore(text.subscribe, text.get);
  return (
    <TextInput
      {...accessibility(modifiers)}
      placeholder={placeholder}
      value={value}
      onChangeText={(next) => {
        text.set(next);
        onTextChange?.(next);
      }}
      onFocus={() => onFocusChange?.(true)}
      onBlur={() => onFocusChange?.(false)}
      onSubmitEditing={() => argument<() => void>(modifiers, 'onSubmit')?.()}
    />
  );
}
