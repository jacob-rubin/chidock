import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { cssInterop } from 'nativewind';

cssInterop(BlurView, { className: 'style' });
cssInterop(LinearGradient, { className: 'style' });
