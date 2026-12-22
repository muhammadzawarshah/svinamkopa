import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../l10n/i18n.dart';

const swPaper = Color(0xFFFCFAF6);
const swInk = Color(0xFF3E4832);
const swMuted = Color(0xFF5C5F55);
const swGreen = Color(0xFF7C8069);

TextStyle swText({double size = 16, Color color = swInk}) =>
    TextStyle(fontFamily: 'Karla', fontSize: size, color: color, height: 1.3);

class SwHeading extends StatelessWidget {
  const SwHeading(this.text, {super.key, this.center = false, this.size = 34});
  final String text;
  final bool center;
  final double size;
  @override
  Widget build(BuildContext context) => Text(
    text,
    textAlign: center ? TextAlign.center : TextAlign.left,
    style: TextStyle(
      fontFamily: 'Cormorant Garamond',
      fontSize: size,
      fontStyle: FontStyle.italic,
      fontWeight: FontWeight.w700,
      height: 1.04,
      color: swInk,
    ),
  );
}

/// Reference artwork is cropped from the supplied PDF, not recreated.
Widget swAsset(String name, {BoxFit fit = BoxFit.contain}) =>
    Image.asset('assets/swinamkopa/$name.png', fit: fit);

class SwCanvas extends StatelessWidget {
  const SwCanvas({super.key, required this.builder});
  final Widget Function(double height) builder;
  @override
  Widget build(BuildContext context) => Theme(
    data: ThemeData(
      useMaterial3: true,
      scaffoldBackgroundColor: swPaper,
      fontFamily: 'Karla',
      colorScheme: ColorScheme.fromSeed(seedColor: swGreen),
    ),
    child: Scaffold(
      backgroundColor: swPaper,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final width = math.min(constraints.maxWidth, 500.0);
            final scale = width / 390;
            final height = math.max(810.0, constraints.maxHeight / scale);
            return SingleChildScrollView(
              child: Center(
                child: SizedBox(
                  width: width,
                  height: height * scale,
                  child: FittedBox(
                    alignment: Alignment.topCenter,
                    fit: BoxFit.fill,
                    child: SizedBox(
                      width: 390,
                      height: height,
                      child: builder(height),
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ),
    ),
  );
}

class SwButton extends StatelessWidget {
  const SwButton(
    this.label, {
    super.key,
    required this.onTap,
    this.secondary = false,
    this.arrow = false,
    this.busy = false,
  });
  final String label;
  final VoidCallback? onTap;
  final bool secondary, arrow, busy;
  @override
  Widget build(BuildContext context) => Container(
    height: 56,
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(40),
      color: secondary ? Colors.white : null,
      gradient: secondary
          ? null
          : const LinearGradient(
              colors: [swInk, swInk, Color(0xFF60664F)],
              stops: [0, .55, 1],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
      border: secondary ? Border.all(color: const Color(0xFFECEAE4)) : null,
      boxShadow: [
        BoxShadow(
          color: Colors.black.withValues(alpha: secondary ? .06 : .18),
          blurRadius: secondary ? 4 : 15,
          offset: Offset(0, secondary ? 3 : 10),
        ),
      ],
    ),
    child: Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(40),
      child: InkWell(
        borderRadius: BorderRadius.circular(40),
        onTap: busy ? null : onTap,
        child: Center(
          child: busy
              ? const SizedBox(
                  width: 22,
                  height: 22,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: Colors.white,
                  ),
                )
              : Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      label,
                      style: swText(
                        size: 18,
                        color: secondary ? swMuted : Colors.white,
                      ),
                    ),
                    if (arrow) ...[
                      const SizedBox(width: 18),
                      const Icon(
                        Icons.arrow_forward,
                        color: Colors.white,
                        size: 23,
                      ),
                    ],
                  ],
                ),
        ),
      ),
    ),
  );
}

Widget swBack(VoidCallback onTap, {bool close = false}) => Material(
  color: Colors.white,
  shape: const CircleBorder(),
  elevation: 1,
  shadowColor: Colors.black.withValues(alpha: .1),
  child: IconButton(
    onPressed: onTap,
    tooltip: close ? tr('Close') : tr('Back'),
    icon: Icon(close ? Icons.close : Icons.arrow_back, size: 21, color: swInk),
  ),
);

Widget swLink(String label, VoidCallback? onTap) => TextButton(
  onPressed: onTap,
  child: Text(
    label,
    style: swText().copyWith(decoration: TextDecoration.underline),
  ),
);
