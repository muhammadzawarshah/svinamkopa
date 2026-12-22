import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'studio_widgets.dart';
import '../../l10n/i18n.dart';

const splashPaper = Color(0xFFF6F2E9);
const _sage = Color(0xFF7C8069);

/// The website loader's seal, drawing ring and botanical sprigs, painted natively.
class SplashBrand extends StatelessWidget {
  const SplashBrand({
    super.key,
    required this.intro,
    required this.motion,
    this.name = '',
  });
  final double intro;
  final double motion;
  final String name;

  double _reveal(double start, double end) => Curves.easeOutCubic.transform(
    ((intro - start) / (end - start)).clamp(0.0, 1.0),
  );

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final width = math.min(340.0, math.max(0.0, constraints.maxWidth - 40));
      final stage = math.min(280.0, width);
      final logo = stage * .48;
      final reveal = _reveal(.06, .62);
      return Stack(
        children: [
          Positioned.fill(
            child: IgnorePointer(child: CustomPaint(painter: _Petals(motion))),
          ),
          Positioned.fill(
            bottom: 58,
            child: Center(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: SizedBox(
                  width: width,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      SizedBox(
                        width: stage,
                        height: stage * 260 / 280,
                        child: Stack(
                          children: [
                            Positioned.fill(
                              child: CustomPaint(
                                painter: _Wreath(intro, motion),
                              ),
                            ),
                            Positioned(
                              left: (stage - logo) / 2,
                              top: stage * .4 - logo / 2,
                              width: logo,
                              height: logo,
                              child: Opacity(
                                opacity: reveal,
                                child: Transform.scale(
                                  scale:
                                      .84 +
                                      reveal * .16 +
                                      math.sin(motion * math.pi * 2) * .008,
                                  child: DecoratedBox(
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      color: Colors.white,
                                      border: Border.all(
                                        color: const Color(0xFFFCFAF6),
                                        width: 3,
                                      ),
                                      boxShadow: const [
                                        BoxShadow(
                                          color: Color(0x193A402E),
                                          blurRadius: 36,
                                          offset: Offset(0, 13),
                                        ),
                                      ],
                                    ),
                                    child: Padding(
                                      padding: const EdgeInsets.all(3),
                                      child: StudioSeal(size: logo - 6),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 20),
                      // A single accessible brand label wraps the artwork; letters are decorative.
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            for (var i = 0; i < 'Svinamkopa'.length; i++)
                              Opacity(
                                opacity: _reveal(
                                  .25 + i * .033,
                                  .64 + i * .033,
                                ),
                                child: Transform.translate(
                                  offset: Offset(
                                    0,
                                    9 *
                                        (1 -
                                            _reveal(
                                              .25 + i * .033,
                                              .64 + i * .033,
                                            )),
                                  ),
                                  child: Text(
                                    'Svinamkopa'[i],
                                    style: const TextStyle(
                                      fontFamily: 'Cormorant Garamond',
                                      fontSize: 38,
                                      height: 1.18,
                                      fontWeight: FontWeight.w500,
                                      letterSpacing: 1.6,
                                      color: Color(0xFF4F5543),
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                      if (name.isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 10),
                          child: Opacity(
                            opacity: _reveal(.5, 1),
                            child: Text(
                              name,
                              textAlign: TextAlign.center,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontFamily: 'Cormorant Garamond',
                                fontSize: 20,
                                fontStyle: FontStyle.italic,
                                color: _sage,
                              ),
                            ),
                          ),
                        ),
                      const SizedBox(height: 28),
                      Opacity(
                        opacity: _reveal(.55, .9),
                        child: SizedBox(
                          width: 132,
                          height: 1.5,
                          child: CustomPaint(painter: _LoadingLine(motion)),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
          Positioned(
            left: 20,
            right: 20,
            bottom: 24,
            child: Opacity(
              opacity: _reveal(.45, .85),
              child: Text(
                tr('YOUR MOMENTS, FOREVER'),
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 11,
                  letterSpacing: 2.8,
                  fontWeight: FontWeight.w500,
                  color: _sage,
                ),
              ),
            ),
          ),
        ],
      );
    },
  );
}

class _Wreath extends CustomPainter {
  _Wreath(this.intro, this.motion);
  final double intro, motion;
  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.width / 280, size.height / 260);
    const centre = Offset(140, 112);
    final progress = Curves.easeInOutCubic.transform(
      (intro / .88).clamp(0.0, 1.0),
    );
    final paint = Paint()..isAntiAlias = true;
    for (var i = 0; i < 72; i++) {
      final angle = i * math.pi * 2 / 72 + motion * math.pi / 4;
      paint.color = const Color(0xFFC3C5B3).withValues(alpha: .75 * progress);
      canvas.drawCircle(
        centre + Offset(math.cos(angle), math.sin(angle)) * 103,
        .7,
        paint,
      );
    }
    paint
      ..color = const Color(0xFFDED6C6)
      ..style = PaintingStyle.stroke
      ..strokeWidth = .6;
    canvas.drawCircle(centre, 82, paint);
    paint
      ..color = _sage
      ..strokeWidth = 1.15
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(
      Rect.fromCircle(center: centre, radius: 94),
      -math.pi / 2,
      math.pi * 2 * progress,
      false,
      paint,
    );
    final spark = ((intro - .65) / .35).clamp(0.0, 1.0);
    final angle = -math.pi / 2 + motion * math.pi * 2;
    final point = centre + Offset(math.cos(angle), math.sin(angle)) * 94;
    paint
      ..style = PaintingStyle.fill
      ..color = const Color(0xFFB08D81).withValues(alpha: spark);
    canvas.drawCircle(point, 2.8, paint);
    canvas.drawCircle(
      point,
      6,
      Paint()..color = const Color(0xFFB08D81).withValues(alpha: .10 * spark),
    );
    _sprig(canvas, false);
    _sprig(canvas, true);
    canvas.restore();
  }

  void _sprig(Canvas canvas, bool mirror) {
    canvas.save();
    if (mirror) {
      canvas.translate(280, 0);
      canvas.scale(-1, 1);
    }
    canvas.translate(2, 141);
    canvas.scale(.32);
    final stem = Path()
      ..moveTo(25, 294)
      ..cubicTo(48, 221, 65, 144, 144, 16)
      ..moveTo(65, 185)
      ..lineTo(19, 133)
      ..moveTo(89, 128)
      ..lineTo(157, 92)
      ..moveTo(115, 69)
      ..lineTo(87, 21);
    final stemPaint = Paint()
      ..color = const Color(0xFF8D937A)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;
    final progress = ((intro - .15) / .7).clamp(0.0, 1.0);
    for (final metric in stem.computeMetrics()) {
      canvas.drawPath(
        metric.extractPath(0, metric.length * progress),
        stemPaint,
      );
    }
    final leaves = [
      Path()
        ..moveTo(43, 242)
        ..cubicTo(-1, 232, 0, 202, 2, 190)
        ..cubicTo(33, 198, 45, 214, 43, 242)
        ..close(),
      Path()
        ..moveTo(50, 218)
        ..cubicTo(88, 222, 108, 193, 111, 179)
        ..cubicTo(77, 179, 57, 191, 50, 218)
        ..close(),
      Path()
        ..moveTo(65, 185)
        ..cubicTo(29, 180, 15, 151, 19, 133)
        ..cubicTo(48, 140, 65, 160, 65, 185)
        ..close(),
      Path()
        ..moveTo(77, 151)
        ..cubicTo(105, 162, 138, 138, 144, 117)
        ..cubicTo(112, 115, 89, 131, 77, 151)
        ..close(),
      Path()
        ..moveTo(96, 113)
        ..cubicTo(62, 103, 52, 72, 57, 58)
        ..cubicTo(84, 70, 97, 88, 96, 113)
        ..close(),
      Path()
        ..moveTo(106, 88)
        ..cubicTo(135, 99, 158, 79, 170, 55)
        ..cubicTo(135, 53, 117, 65, 106, 88)
        ..close(),
      Path()
        ..moveTo(123, 51)
        ..cubicTo(102, 51, 86, 38, 87, 21)
        ..cubicTo(108, 24, 120, 35, 123, 51)
        ..close(),
      Path()
        ..moveTo(135, 31)
        ..cubicTo(129, 8, 147, 1, 157, 2)
        ..cubicTo(162, 17, 148, 29, 135, 31)
        ..close(),
    ];
    for (var i = 0; i < leaves.length; i++) {
      final opacity = ((intro - .3 - i * .045) / .28).clamp(0.0, 1.0);
      canvas.drawPath(
        leaves[i],
        Paint()
          ..color = const Color(0xFF8D937A).withValues(alpha: opacity * .18),
      );
      canvas.drawPath(
        leaves[i],
        Paint()
          ..color = const Color(0xFF8D937A).withValues(alpha: opacity * .65)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1,
      );
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_Wreath old) => intro != old.intro || motion != old.motion;
}

class _LoadingLine extends CustomPainter {
  _LoadingLine(this.motion);
  final double motion;
  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    canvas.drawRect(rect, Paint()..color = const Color(0xFFDBD8CB));
    final x = ((motion * 2) % 1) * (size.width + 112) - 56;
    canvas.save();
    canvas.clipRect(rect);
    final gleam = Rect.fromLTWH(x, 0, 56, size.height);
    canvas.drawRect(
      gleam,
      Paint()
        ..shader = const LinearGradient(
          colors: [Color(0x007C8069), Color(0xFF60664F), Color(0x007C8069)],
        ).createShader(gleam),
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(_LoadingLine old) => motion != old.motion;
}

class _Petals extends CustomPainter {
  _Petals(this.motion);
  final double motion;
  @override
  void paint(Canvas canvas, Size size) {
    const positions = [
      Offset(.13, .19),
      Offset(.86, .3),
      Offset(.24, .78),
      Offset(.78, .83),
      Offset(.08, .58),
      Offset(.92, .66),
    ];
    final paint = Paint()
      ..color = const Color(0xFFC9B8AA).withValues(alpha: .14);
    for (var i = 0; i < positions.length; i++) {
      final p = positions[i];
      canvas.save();
      canvas.translate(
        p.dx * size.width + math.sin(motion * math.pi * 2 + i) * 5,
        p.dy * size.height + math.cos(motion * math.pi * 2 + i) * 6,
      );
      canvas.rotate(i * .9 + math.sin(motion * math.pi * 2) * .12);
      canvas.drawPath(
        Path()
          ..moveTo(0, -7)
          ..quadraticBezierTo(9, -1, 0, 7)
          ..quadraticBezierTo(-6, 0, 0, -7)
          ..close(),
        paint,
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_Petals old) => motion != old.motion;
}
