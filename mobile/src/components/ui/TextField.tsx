import { TextField as SwiftUITextField, useNativeState } from '@expo/ui/swift-ui';
import {
  accessibilityLabel as accessibilityLabelModifier,
  autocorrectionDisabled,
  font,
  foregroundStyle,
  frame,
  onSubmit as onSubmitModifier,
  submitLabel,
  textInputAutocapitalization,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useEffect, useRef } from 'react';
import { colors } from '@/theme/colors';
import { SwiftUIHost } from './SwiftUIHost';

export interface TextFieldProps {
  accessibilityLabel: string;
  value: string;
  onChangeText: (text: string) => void;
  height: number;
  placeholder?: string;
  autoFocus?: boolean;
  autoCapitalize?: Parameters<typeof textInputAutocapitalization>[0];
  returnKey: Parameters<typeof submitLabel>[0];
  onSubmit?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
}

/** A SwiftUI text field that takes the free width of its parent. */
export function TextField({
  accessibilityLabel,
  value,
  onChangeText,
  height,
  placeholder,
  autoFocus,
  autoCapitalize = 'sentences',
  returnKey,
  onSubmit,
  onFocus,
  onBlur,
}: TextFieldProps) {
  const text = useNativeState(value);
  // Typed values the parent hasn't rendered yet, oldest first.
  const typed = useRef([value]);

  // Write only values the app set. Writing typed text back would undo faster typing.
  useEffect(() => {
    const index = typed.current.lastIndexOf(value);
    if (index >= 0) {
      typed.current = typed.current.slice(index);
      return;
    }
    typed.current = [value];
    text.set(value);
  }, [text, value]);

  return (
    <SwiftUIHost style={{ height, alignSelf: 'stretch' }}>
      <SwiftUITextField
        text={text}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onTextChange={(next) => {
          if (next === typed.current.at(-1)) return;
          typed.current.push(next);
          onChangeText(next);
        }}
        onFocusChange={(focused) => (focused ? onFocus?.() : onBlur?.())}
        modifiers={[
          font({ textStyle: 'body' }),
          foregroundStyle(colors.textPrimary),
          tint(colors.accent),
          autocorrectionDisabled(),
          textInputAutocapitalization(autoCapitalize),
          submitLabel(returnKey),
          onSubmitModifier(() => onSubmit?.()),
          accessibilityLabelModifier(accessibilityLabel),
          frame({ height }),
        ]}
      />
    </SwiftUIHost>
  );
}
