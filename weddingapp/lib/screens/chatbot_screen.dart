import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../config/legal_links.dart';

import '../data/mock_wedding_data.dart';
import '../models/wedding_models.dart';
import '../services/api_service.dart';
import '../theme/wedding_theme.dart';
import '../widgets/paper_background.dart';
import '../widgets/app_components.dart';
import '../widgets/animated_emoji.dart';
import '../l10n/i18n.dart';

class ChatbotScreen extends StatefulWidget {
  const ChatbotScreen({super.key});

  @override
  State<ChatbotScreen> createState() => _ChatbotScreenState();
}

class _ChatbotScreenState extends State<ChatbotScreen> {
  final _messageController = TextEditingController();
  final List<ChatMessage> _messages = [
    ChatMessage(
      text:
          tr('Hi! 👋 I am the wedding assistant. Ask me anything about the wedding — venue, timings, events, family, gifts, live stream and more. If I am unsure, I will forward your question to the admin.'),
      isGuest: false,
    ),
  ].toList();

  bool _sending = false;

  static const _consentKey = 'ai_assistant_consent';

  /// Guideline 5.1.2(i): before the first question leaves the phone, say that
  /// it goes to a third-party AI service and ask for permission. Remembered
  /// once given.
  Future<bool> _ensureConsent() async {
    final prefs = await SharedPreferences.getInstance();
    if (prefs.getBool(_consentKey) ?? false) return true;
    if (!mounted) return false;
    final agreed = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (dialog) => AlertDialog(
        title: Text(tr('Use the AI assistant?')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              tr('Your questions are sent to a third-party AI service '
              '(OpenRouter, with OpenAI as a backup), together with the '
              "wedding's public details, so it can answer you. Don't include "
              'private information such as passwords or card numbers.\n\n'
              'Questions it cannot answer are passed to the couple.'),
            ),
            const SizedBox(height: 8),
            TextButton(
              style: TextButton.styleFrom(padding: EdgeInsets.zero),
              onPressed: () => openLegalPage(dialog, LegalPage.privacy),
              child: Text(tr('Read the Privacy Policy')),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: Text(tr('Not now')),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: Text(tr('I agree')),
          ),
        ],
      ),
    );
    if (agreed == true) await prefs.setBool(_consentKey, true);
    return agreed == true;
  }

  Future<void> _send() async {
    final text = _messageController.text.trim();
    if (text.isEmpty || _sending) return;
    if (!await _ensureConsent() || !mounted) return;

    _messageController.clear();
    setState(() {
      _messages.add(ChatMessage(text: text, isGuest: true));
      _sending = true;
    });

    final reply = await _answerFor(text);
    if (!mounted) return;
    setState(() {
      _messages.add(ChatMessage(text: reply, isGuest: false));
      _sending = false;
    });
  }

  /// Asks the shared backend FAQ assistant (so unanswered questions land in the
  /// same organizer handoff queue as the website). When the server is
  /// unreachable the question is queued locally for an admin to answer — no
  /// canned/dummy answers are returned.
  Future<String> _answerFor(String question) async {
    final remote = await ApiService.instance.askChatbot(question);
    if (remote != null) {
      if (!remote.answered) AppState.addQuestion(question);
      return remote.answer;
    }

    AppState.addQuestion(question);
    return tr('I do not have a confirmed answer yet. I sent this to the organizer dashboard, and an admin can reply.');
  }

  @override
  void dispose() {
    _messageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PaperBackground(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: Text(tr('Wedding assistant'))),
        body: SafeArea(
          top: false,
          child: Column(
            children: [
              Expanded(
                child: ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: _messages.length + 1,
                  itemBuilder: (context, index) {
                    if (index == 0) {
                      return Padding(
                        padding: EdgeInsets.only(bottom: 24),
                        child: WeddingPageIntro(
                          title: tr('A little help, always. 💬'),
                          description:
                              tr('From ceremony times to finding the venue, ask your wedding assistant.'),
                          icon: Icons.auto_awesome_rounded,
                          eyebrow: tr('YOUR WEDDING CONCIERGE'),
                        ),
                      );
                    }
                    final message = _messages[index - 1];
                    return Align(
                      alignment: message.isGuest
                          ? Alignment.centerRight
                          : Alignment.centerLeft,
                      child: Container(
                        constraints: const BoxConstraints(maxWidth: 320),
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                        decoration: BoxDecoration(
                          color: message.isGuest
                              ? WeddingColors.gallery
                              : WeddingColors.white,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(
                            color: message.isGuest
                                ? Colors.transparent
                                : WeddingColors.line,
                          ),
                        ),
                        child: EmojiText(
                          message.text,
                          style: TextStyle(
                            fontFamily: WeddingType.sans,
                            fontSize: 14.5,
                            height: 1.5,
                            color: message.isGuest
                                ? WeddingColors.white
                                : WeddingColors.ink,
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                child: Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _messageController,
                        decoration: InputDecoration(
                          hintText: tr('Ask a question...'),
                        ),
                        onSubmitted: (_) => _send(),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filled(
                      tooltip: tr('Send message'),
                      onPressed: _sending ? null : _send,
                      icon: _sending
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.send),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
