import { BlurView } from 'expo-blur';
import { GlassView } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import { cssInterop } from 'nativewind';

cssInterop(BlurView, { className: 'style' });
cssInterop(GlassView, { className: 'style' });
cssInterop(LinearGradient, { className: 'style' });
