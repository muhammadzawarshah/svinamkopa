import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'studio/studio_home_widgets.dart';
import 'animated_emoji.dart';
import '../l10n/i18n.dart';
import 'language_toggle.dart';

/// Shared visual language for finding a wedding and opening its private space.
class WeddingAccessShell extends StatelessWidget {
  const WeddingAccessShell({
    super.key,
    required this.title,
    required this.accent,
    required this.description,
    required this.child,
    required this.onBack,
    this.weddingName,
    this.busy = false,
  });
  final String title, accent, description;
  final String? weddingName;
  final Widget child;
  final VoidCallback onBack;
  final bool busy;

  @override
  Widget build(BuildContext context) => Theme(
    data: HomeTheme.themeData,
    child: AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: HomeColors.surface2,
        systemNavigationBarIconBrightness: Brightness.dark,
      ),
      child: Scaffold(
        backgroundColor: HomeColors.surface2,
        appBar: AppBar(
          automaticallyImplyLeading: false,
          backgroundColor: HomeColors.wine,
          surfaceTintColor: Colors.transparent,
          foregroundColor: Colors.white,
          elevation: 0,
          toolbarHeight: 64,
          leadingWidth: 64,
          leading: Padding(
            padding: const EdgeInsets.only(left: 10),
            child: Center(
              child: IconButton(
                key: const ValueKey('wedding-access-back'),
                tooltip: tr('Back'),
                onPressed: busy ? null : onBack,
                style: IconButton.styleFrom(
                  foregroundColor: Colors.white,
                  backgroundColor: Colors.white.withValues(alpha: .1),
                  minimumSize: const Size(44, 44),
                ),
                icon: const Icon(Icons.arrow_back_rounded, size: 20),
              ),
            ),
          ),
          titleSpacing: 5,
          title: const FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(
              'Svinamkopa',
              style: TextStyle(
                fontFamily: 'Italiana',
                color: Colors.white,
                fontSize: 22,
              ),
            ),
          ),
          actions: const [
            Center(child: LanguageToggle(light: true)),
            Padding(
              padding: EdgeInsets.only(left: 10, right: 20),
              child: Icon(
                Icons.lock_outline_rounded,
                color: HomeColors.roseSoft,
                size: 19,
              ),
            ),
          ],
        ),
        body: Align(
          alignment: Alignment.topCenter,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 600),
            child: SafeArea(
              top: false,
              child: SingleChildScrollView(
                keyboardDismissBehavior:
                    ScrollViewKeyboardDismissBehavior.onDrag,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    SizedBox(
                      height: 156,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          Image.asset(
                            'assets/marketing/onboarding-day.webp',
                            fit: BoxFit.cover,
                            alignment: const Alignment(.7, -.1),
                            excludeFromSemantics: true,
                          ),
                          const DecoratedBox(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.centerLeft,
                                end: Alignment.centerRight,
                                colors: [Color(0xEB3E4832), Color(0x553E4832)],
                              ),
                            ),
                          ),
                          Positioned(
                            left: 26,
                            right: 26,
                            bottom: 38,
                            child: Text(
                              tr('EVERY GUEST. EVERY PERSPECTIVE.'),
                              style: TextStyle(
                                fontFamily: 'Karla',
                                fontSize: 11,
                                letterSpacing: 1.65,
                                fontWeight: FontWeight.w600,
                                color: HomeColors.roseSoft,
                              ),
                            ),
                          ),
                          const Positioned(
                            left: 0,
                            right: 0,
                            bottom: -1,
                            height: 20,
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                color: HomeColors.surface2,
                                borderRadius: BorderRadius.vertical(
                                  top: Radius.circular(24),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(24, 24, 24, 24),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (weddingName != null &&
                              weddingName!.trim().isNotEmpty) ...[
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 13,
                                vertical: 10,
                              ),
                              decoration: BoxDecoration(
                                color: HomeColors.blush,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Row(
                                children: [
                                  const Icon(
                                    Icons.favorite_border_rounded,
                                    color: HomeColors.rose,
                                    size: 15,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      weddingName!,
                                      style: HomeTheme.small.copyWith(
                                        color: HomeColors.rose,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 20),
                          ],
                          Text(
                            tr("YOU'RE INVITED"),
                            style: TextStyle(
                              fontFamily: 'Karla',
                              fontSize: 11,
                              letterSpacing: 2,
                              fontWeight: FontWeight.w600,
                              color: HomeColors.rose,
                            ),
                          ),
                          const SizedBox(height: 13),
                          Semantics(
                            header: true,
                            child: HomeHeading(title, accent: accent, size: 32),
                          ),
                          const SizedBox(height: 13),
                          EmojiText(description, style: HomeTheme.body),
                          const SizedBox(height: 25),
                          child,
                          const SizedBox(height: 22),
                          const Divider(height: 1, color: HomeColors.lineSoft),
                          const SizedBox(height: 18),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(
                                Icons.lock_outline_rounded,
                                size: 13,
                                color: HomeColors.muted,
                              ),
                              SizedBox(width: 7),
                              Flexible(
                                child: Text(
                                  tr('Only invited guests. Always private.'),
                                  textAlign: TextAlign.center,
                                  style: HomeTheme.small,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class AccessFormCard extends StatelessWidget {
  const AccessFormCard({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(20),
      border: Border.all(color: HomeColors.lineSoft),
      boxShadow: HomeTheme.shadowSmall,
    ),
    child: child,
  );
}

class InvitationPinField extends StatefulWidget {
  const InvitationPinField({
    super.key,
    required this.controller,
    required this.onSubmitted,
    this.onChanged,
    this.enabled = true,
    this.hasError = false,
  });
  final TextEditingController controller;
  final VoidCallback onSubmitted;
  final ValueChanged<String>? onChanged;
  final bool enabled, hasError;
  @override
  State<InvitationPinField> createState() => _InvitationPinFieldState();
}

class _InvitationPinFieldState extends State<InvitationPinField> {
  bool _focused = false;
  @override
  Widget build(BuildContext context) {
    final height =
        64.0 +
        (MediaQuery.textScalerOf(context).scale(28) - 28).clamp(
          0,
          double.infinity,
        );
    return Semantics(
      label: tr('4-digit access code'),
      child: Focus(
        onFocusChange: (focused) => setState(() => _focused = focused),
        child: SizedBox(
          height: height,
          child: Stack(
            fit: StackFit.expand,
            children: [
              ExcludeSemantics(
                child: ValueListenableBuilder<TextEditingValue>(
                  valueListenable: widget.controller,
                  builder: (context, value, _) => Row(
                    children: List.generate(4, (index) {
                      final filled = index < value.text.length;
                      final active =
                          _focused && index == value.text.length.clamp(0, 3);
                      return Expanded(
                        child: Padding(
                          padding: EdgeInsets.only(right: index == 3 ? 0 : 8),
                          child: AnimatedContainer(
                            duration: MediaQuery.disableAnimationsOf(context)
                                ? Duration.zero
                                : const Duration(milliseconds: 160),
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: active
                                  ? HomeColors.blush
                                  : HomeColors.surface2,
                              borderRadius: BorderRadius.circular(13),
                              border: Border.all(
                                color: widget.hasError || active
                                    ? HomeColors.rose
                                    : filled
                                    ? const Color(0xFFC8CABD)
                                    : HomeColors.line,
                                width: widget.hasError || active ? 1.5 : 1,
                              ),
                            ),
                            child: Text(
                              filled ? value.text[index] : '\u00b7',
                              style: TextStyle(
                                fontFamily: 'Karla',
                                fontSize: 28,
                                fontWeight: FontWeight.w600,
                                color: filled
                                    ? HomeColors.ink
                                    : const Color(0xFFBFC3B0),
                              ),
                            ),
                          ),
                        ),
                      );
                    }),
                  ),
                ),
              ),
              TextField(
                key: const ValueKey('invitation-pin-input'),
                controller: widget.controller,
                enabled: widget.enabled,
                keyboardType: TextInputType.number,
                textInputAction: TextInputAction.done,
                inputFormatters: [
                  FilteringTextInputFormatter.digitsOnly,
                  LengthLimitingTextInputFormatter(4),
                ],
                autocorrect: false,
                enableSuggestions: false,
                showCursor: false,
                style: const TextStyle(fontSize: 28, color: Colors.transparent),
                cursorColor: Colors.transparent,
                decoration: const InputDecoration(
                  border: InputBorder.none,
                  enabledBorder: InputBorder.none,
                  focusedBorder: InputBorder.none,
                  disabledBorder: InputBorder.none,
                  fillColor: Colors.transparent,
                  filled: true,
                  contentPadding: EdgeInsets.zero,
                  isDense: true,
                ),
                onTap: () =>
                    widget.controller.selection = TextSelection.collapsed(
                      offset: widget.controller.text.length,
                    ),
                onChanged: widget.onChanged,
                onSubmitted: (_) => widget.onSubmitted(),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class AccessError extends StatelessWidget {
  const AccessError(this.message, {super.key});
  final String message;
  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Padding(
      padding: const EdgeInsets.only(top: 14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(
            Icons.error_outline_rounded,
            size: 16,
            color: HomeColors.rose,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: HomeTheme.small.copyWith(color: HomeColors.rose),
            ),
          ),
        ],
      ),
    ),
  );
}

class AccessButton extends StatelessWidget {
  const AccessButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.busy = false,
  });
  final String label;
  final VoidCallback onPressed;
  final bool busy;
  @override
  Widget build(BuildContext context) => SizedBox(
    width: double.infinity,
    child: FilledButton(
      onPressed: busy ? null : onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: HomeColors.rose,
        foregroundColor: Colors.white,
        disabledBackgroundColor: const Color(0xFFD4D6C8),
        disabledForegroundColor: Colors.white,
        minimumSize: const Size(48, 54),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
        shape: const StadiumBorder(),
        textStyle: const TextStyle(
          fontFamily: 'Karla',
          fontSize: 14.5,
          fontWeight: FontWeight.w600,
        ),
      ),
      child: busy
          ? const SizedBox(
              width: 20,
              height: 20,
              child: CircularProgressIndicator(
                color: Colors.white,
                strokeWidth: 2,
              ),
            )
          : Row(
              children: [
                const SizedBox(width: 27),
                Expanded(child: Text(label, textAlign: TextAlign.center)),
                const SizedBox(width: 10),
                const Icon(Icons.arrow_forward_rounded, size: 17),
              ],
            ),
    ),
  );
}
