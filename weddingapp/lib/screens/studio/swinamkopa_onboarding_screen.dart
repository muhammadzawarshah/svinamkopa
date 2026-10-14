import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'studio_auth_screen.dart';
import 'swinamkopa_ui.dart';

class SwinamkopaOnboardingScreen extends StatefulWidget {
  const SwinamkopaOnboardingScreen({super.key, this.welcome = false});
  final bool welcome;
  @override
  State<SwinamkopaOnboardingScreen> createState() => _OnboardingState();
}

class _OnboardingState extends State<SwinamkopaOnboardingScreen> {
  late int _page = widget.welcome ? 3 : 0;
  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    final prefs = await SharedPreferences.getInstance();
    if (mounted && prefs.getBool('swinamkopa_onboarded') == true) {
      setState(() => _page = 3);
    }
  }

  Future<void> _next({bool skip = false}) async {
    if (_page < 2 && !skip) {
      setState(() => _page++);
      return;
    }
    await (await SharedPreferences.getInstance()).setBool(
      'swinamkopa_onboarded',
      true,
    );
    if (mounted) {
      setState(() => _page = 3);
    }
  }

  void _auth(StudioAuthMode mode) => Navigator.push(
    context,
    MaterialPageRoute(builder: (_) => StudioAuthScreen(mode: mode)),
  );
  @override
  Widget build(BuildContext context) => SwCanvas(
    builder: (h) {
      if (_page == 3)
        return Stack(
          children: [
            Positioned(
              left: 91,
              right: 91,
              top: h * .28,
              height: 202,
              child: swAsset('brand'),
            ),
            Positioned(
              left: 24,
              right: 24,
              top: h * .55,
              child: const SwHeading(
                'Welcome To\nSwinamkopa',
                center: true,
                size: 36,
              ),
            ),
            Positioned(
              left: 24,
              right: 24,
              top: h * .66,
              child: Text(
                'Your special moments,\nmade to last',
                textAlign: TextAlign.center,
                style: swText(size: 17, color: swMuted),
              ),
            ),
            Positioned(
              left: 24,
              right: 24,
              bottom: 96,
              child: SwButton(
                'Sign up',
                onTap: () => _auth(StudioAuthMode.signup),
              ),
            ),
            Positioned(
              left: 24,
              right: 24,
              bottom: 24,
              child: SwButton(
                'Login',
                secondary: true,
                onTap: () => _auth(StudioAuthMode.login),
              ),
            ),
          ],
        );
      const titles = [
        'Create Your\nPrivate Space',
        'Invite The\nPeople You Love',
        'Keep The\nMoments Forever',
      ];
      const descriptions = [
        'Plan your event, add the details, Sharing\neverything in one Beautiful Space.',
        'Share a link or access code and bring everyone\ntogether. no sign up needed for guests.',
        'Collect photos, videos and memories\nfrom your guests and relive them anytime.',
      ];
      return Stack(
        children: [
          if (_page > 0)
            Positioned(
              left: 24,
              top: 45,
              child: IconButton(
                onPressed: () => setState(() => _page--),
                icon: const Icon(Icons.arrow_back, size: 22),
              ),
            ),
          Positioned(
            right: 16,
            top: 45,
            child: TextButton(
              onPressed: () => _next(skip: true),
              child: Text('Skip', style: swText()),
            ),
          ),
          Positioned(
            left: 0,
            right: 0,
            top: 90,
            height: h * .52,
            child: swAsset('onboarding-${_page + 1}', fit: BoxFit.contain),
          ),
          Positioned(
            left: 16,
            right: 16,
            bottom: 177,
            child: SwHeading(titles[_page], center: true, size: 44),
          ),
          Positioned(
            left: 16,
            right: 16,
            bottom: 120,
            child: Text(
              descriptions[_page],
              textAlign: TextAlign.center,
              style: swText(size: 16),
            ),
          ),
          Positioned(
            left: 20,
            right: 20,
            bottom: 32,
            child: SwButton('Next', arrow: true, onTap: _next),
          ),
        ],
      );
    },
  );
}
