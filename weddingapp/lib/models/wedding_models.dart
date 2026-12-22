import 'package:flutter/material.dart';

import '../config/app_config.dart';
import '../l10n/i18n.dart';

enum UserRole { guest, organizer, superAdmin }

/// Maps the backend role strings (`guest`, `organizer`, `super_admin`) to the
/// app's [UserRole] enum. Defaults to [UserRole.guest] for anything unknown.
UserRole userRoleFromApi(String? value) {
  switch (value) {
    case 'organizer':
      return UserRole.organizer;
    case 'super_admin':
      return UserRole.superAdmin;
    default:
      return UserRole.guest;
  }
}

/// The inverse of [userRoleFromApi]. Used when a session is written to disk,
/// so a remembered guest comes back with the role they logged in as rather
/// than being demoted to a plain guest on the next launch.
String userRoleToApi(UserRole role) => switch (role) {
  UserRole.organizer => 'organizer',
  UserRole.superAdmin => 'super_admin',
  UserRole.guest => 'guest',
};

enum UploadStatus { pending, approved, rejected }

UploadStatus uploadStatusFromApi(String? value) {
  switch (value) {
    case 'approved':
      return UploadStatus.approved;
    case 'rejected':
      return UploadStatus.rejected;
    default:
      return UploadStatus.pending;
  }
}

class AdminUser {
  const AdminUser({required this.name, required this.role, required this.code});

  /// Builds an admin/guest identity from the `user` object returned by
  /// `POST /api/auth/code-login` (`{ sub, role }`).
  factory AdminUser.fromApi(Map<String, dynamic> json, {required String code}) {
    final label = (json['sub'] as String?)?.trim();
    return AdminUser(
      name: (label != null && label.isNotEmpty) ? label : tr('Wedding Guest'),
      role: userRoleFromApi(json['role'] as String?),
      code: code,
    );
  }

  /// Restores an identity saved by [GuestSession] on a previous launch.
  factory AdminUser.fromJson(Map<String, dynamic> json) => AdminUser(
    name: (json['name'] ?? tr('Wedding Guest')).toString(),
    role: userRoleFromApi(json['role'] as String?),
    code: (json['code'] ?? '').toString(),
  );

  final String name;
  final UserRole role;
  final String code;

  Map<String, dynamic> toJson() => {
    'name': name,
    'role': userRoleToApi(role),
    'code': code,
  };

  bool get canModerate =>
      role == UserRole.organizer || role == UserRole.superAdmin;
  bool get canManageFamily => role == UserRole.superAdmin;
}

/// Core wedding details + links managed from the admin "Wedding settings"
/// panel and served by `GET /api/wedding`.
class WeddingOverview {
  const WeddingOverview({
    required this.brideName,
    required this.groomName,
    required this.weddingDate,
    required this.venueName,
    required this.venueAddress,
    required this.mapUrl,
    required this.streamUrl,
    required this.giftUrl,
    this.audioUrl = '',
    this.liveIsActive = false,
    this.liveTitle = '',
    this.heroEyebrow = '',
    this.heroTagline = '',
    this.heroCtaLabel = '',
    this.heroPhotoUrl = '',
    this.heroBackgroundUrl = '',
    this.transportDescription = '',
  });

  factory WeddingOverview.fromApi(Map<String, dynamic> json) {
    String str(String key, String fallback) {
      final value = json[key];
      return (value is String && value.trim().isNotEmpty) ? value : fallback;
    }

    return WeddingOverview(
      brideName: str('brideName', ''),
      groomName: str('groomName', ''),
      weddingDate: str('weddingDate', ''),
      venueName: str('venueName', ''),
      venueAddress: str('venueAddress', ''),
      mapUrl: str('mapUrl', ''),
      streamUrl: str('streamUrl', ''),
      giftUrl: str('giftUrl', ''),
      audioUrl: AppConfig.resolveMedia(str('audioUrl', '')),
      liveIsActive: json['liveIsActive'] == true,
      liveTitle: str('liveTitle', ''),
      // The hero the couple wrote in the admin "Wedding details" panel. The
      // website has always read these; the app used to ignore them and show a
      // hardcoded banner instead, so a couple who changed their own words saw
      // them appear on the site and nowhere on the phone.
      heroEyebrow: str('heroEyebrow', ''),
      heroTagline: str('heroTagline', ''),
      heroCtaLabel: str('heroCtaLabel', ''),
      heroPhotoUrl: AppConfig.resolveMedia(str('heroPhotoUrl', '')),
      heroBackgroundUrl: AppConfig.resolveMedia(str('heroBackgroundUrl', '')),
      transportDescription: str('transportDescription', ''),
    );
  }

  /// Empty placeholder used when the backend is unreachable or has no config
  /// yet. Intentionally blank so no dummy wedding details are ever shown.
  static const WeddingOverview fallback = WeddingOverview(
    brideName: '',
    groomName: '',
    weddingDate: '',
    venueName: '',
    venueAddress: '',
    mapUrl: '',
    streamUrl: '',
    giftUrl: '',
    audioUrl: '',
  );

  /// What the hero says, as the couple set it. Each falls back to the same
  /// default the website uses (`components/home/Hero.tsx`) when left blank.
  final String heroEyebrow;
  final String heroTagline;
  final String heroCtaLabel;
  final String heroPhotoUrl;
  final String heroBackgroundUrl;

  /// The transport note, which the app used to have hardcoded to one couple's
  /// coach from Riga.
  final String transportDescription;

  final String brideName;
  final String groomName;
  final String weddingDate;
  final String venueName;
  final String venueAddress;
  final String mapUrl;
  final String streamUrl;
  final String giftUrl;
  final String audioUrl;
  final bool liveIsActive;
  final String liveTitle;
}

/// A gift option the couple offers for one currency, from
/// `GET /api/wedding/payment-methods`.
///
/// The field names here are the ones the server actually sends
/// (`api/src/database/entities/payment-method.entity.ts`). The app used to
/// parse `accountHolder`, `bankName`, `swiftBic`, `upiId` and `notes` — none
/// of which exist on that row — so every gift card in the app rendered with a
/// title and no details at all, whatever the couple had entered.
class PaymentMethod {
  const PaymentMethod({
    required this.id,
    required this.name,
    required this.currency,
    required this.type,
    required this.link,
    required this.qrUrl,
    required this.accountDetails,
    required this.description,
    this.logoUrl = '',
    this.active = true,
    this.sortOrder = 0,
  });

  factory PaymentMethod.fromApi(Map<String, dynamic> json) {
    String str(String key) => (json[key] ?? '').toString().trim();
    return PaymentMethod(
      id: str('id'),
      name: str('name'),
      currency: str('currency').toUpperCase(),
      // `link`, `qr` or `account` — what the guest is shown.
      type: str('type').isEmpty ? 'link' : str('type'),
      link: str('link'),
      qrUrl: AppConfig.resolveMedia(str('qrUrl')),
      accountDetails: str('accountDetails'),
      description: str('description'),
      logoUrl: AppConfig.resolveMedia(str('logoUrl')),
      active: json['active'] != false,
      sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
    );
  }

  final String id;
  final String name;
  final String currency;
  final String type;
  final String link;
  final String qrUrl;
  final String accountDetails;
  final String description;
  final String logoUrl;
  final bool active;
  final int sortOrder;

  /// What to call this option when the couple left it unnamed.
  String get label {
    if (name.isNotEmpty) return name;
    return switch (type) {
      'qr' => tr('Scan to pay'),
      'account' => tr('Bank transfer'),
      _ => tr('Pay online'),
    };
  }
}

class AccessCodeItem {
  const AccessCodeItem({
    required this.id,
    required this.code,
    required this.role,
    required this.label,
  });

  factory AccessCodeItem.fromApi(Map<String, dynamic> json) {
    return AccessCodeItem(
      id: json['id']?.toString() ?? '',
      code: json['code'] as String? ?? '',
      role: json['role'] as String? ?? 'guest',
      label: json['label'] as String? ?? json['description'] as String? ?? '',
    );
  }

  final String id;
  final String code;
  final String role;
  final String label;
}

/// A home hero carousel slide as managed by admins
/// (`GET /api/wedding/carousel`, `POST/DELETE /api/admin/carousel`).
class CarouselSlide {
  const CarouselSlide({
    required this.id,
    required this.imageUrl,
    required this.caption,
    required this.sortOrder,
  });

  factory CarouselSlide.fromApi(Map<String, dynamic> json) {
    return CarouselSlide(
      id: json['id']?.toString() ?? '',
      imageUrl: AppConfig.resolveMedia(json['imageUrl'] as String? ?? ''),
      caption: json['caption'] as String? ?? '',
      sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
    );
  }

  final String id;
  final String imageUrl;
  final String caption;
  final int sortOrder;
}

class WeddingEvent {
  const WeddingEvent({
    this.id = '',
    required this.title,
    required this.date,
    required this.time,
    required this.venue,
    required this.description,
    this.streamUrl = '',
    this.recordingUrl = '',
    this.isLive = false,
  });

  /// Parses a `GET /api/wedding/events` row
  /// (`{ title, eventDate, eventTime, venue, description, streamUrl,
  /// recordingUrl, isLive }`).
  factory WeddingEvent.fromApi(Map<String, dynamic> json) {
    return WeddingEvent(
      id: json['id']?.toString() ?? '',
      title: json['title'] as String? ?? '',
      date: json['eventDate'] as String? ?? '',
      time: json['eventTime'] as String? ?? '',
      venue: json['venue'] as String? ?? '',
      description: json['description'] as String? ?? '',
      streamUrl: json['streamUrl'] as String? ?? '',
      recordingUrl: json['recordingUrl'] as String? ?? '',
      isLive: json['isLive'] == true,
    );
  }

  /// The workspace's id for this event. Guest uploads are tagged with it, so
  /// it is what the gallery groups by.
  final String id;

  final String title;
  final String date;
  final String time;
  final String venue;
  final String description;
  final String streamUrl;
  final String recordingUrl;
  final bool isLive;

  /// True when the event has a live stream running or a recording to watch.
  bool get hasStream => isLive && streamUrl.isNotEmpty;
  bool get hasRecording => recordingUrl.isNotEmpty || (!isLive && streamUrl.isNotEmpty);
  String get watchUrl => hasStream ? streamUrl : (recordingUrl.isNotEmpty ? recordingUrl : streamUrl);
}

class FamilyMember {
  const FamilyMember({
    required this.name,
    required this.relation,
    required this.side,
    required this.imageAsset,
  });

  /// Parses a `GET /api/wedding/family` row
  /// (`{ name, relation, side, imageUrl }`).
  factory FamilyMember.fromApi(Map<String, dynamic> json) {
    return FamilyMember(
      name: json['name'] as String? ?? '',
      relation: json['relation'] as String? ?? '',
      side: json['side'] as String? ?? '',
      imageAsset: AppConfig.resolveMedia(json['imageUrl'] as String? ?? ''),
    );
  }

  final String name;
  final String relation;
  final String side;
  final String imageAsset;

  /// True when [imageAsset] is a remote URL (loaded with `Image.network`)
  /// rather than a bundled asset path.
  bool get isRemoteImage => imageAsset.startsWith('http');
}

class GalleryItem {
  const GalleryItem({
    required this.title,
    required this.caption,
    required this.imageAsset,
    this.isVideo = false,
  });

  /// Parses a `GET /api/wedding/gallery` row
  /// (`{ title, caption, mediaUrl, mediaType }`).
  factory GalleryItem.fromApi(Map<String, dynamic> json) {
    return GalleryItem(
      title: json['title'] as String? ?? '',
      caption: json['caption'] as String? ?? '',
      imageAsset: AppConfig.resolveMedia(json['mediaUrl'] as String? ?? ''),
      isVideo: (json['mediaType'] as String?) == 'video',
    );
  }

  final String title;
  final String caption;
  final String imageAsset;
  final bool isVideo;

  /// True when [imageAsset] is a remote URL (loaded with `Image.network`)
  /// rather than a bundled asset path.
  bool get isRemoteImage => imageAsset.startsWith('http');
}

class GuestUpload {
  const GuestUpload({
    required this.id,
    required this.guestName,
    required this.caption,
    required this.type,
    required this.fileName,
    required this.fileSizeBytes,
    required this.status,
    this.fileUrl,
    this.eventId = '',
  });

  /// Parses a `GET /api/uploads` row.
  factory GuestUpload.fromApi(Map<String, dynamic> json) {
    final mediaType = (json['mediaType'] as String?) ?? 'photo';
    final url = json['fileUrl'] as String?;
    return GuestUpload(
      id: json['id']?.toString() ?? '',
      guestName: json['guestName'] as String? ?? '',
      caption: json['caption'] as String? ?? '',
      type: mediaType == 'video' ? tr('Video') : tr('Photo'),
      fileName: json['fileName'] as String? ?? '',
      fileSizeBytes: (json['fileSizeBytes'] as num?)?.toInt() ?? 0,
      status: uploadStatusFromApi(json['status'] as String?),
      fileUrl: (url != null && url.isNotEmpty) ? AppConfig.resolveMedia(url) : null,
      eventId: json['eventId']?.toString() ?? '',
    );
  }

  final String id;
  final String guestName;
  final String caption;
  final String type;
  final String fileName;
  final int fileSizeBytes;
  final UploadStatus status;

  /// Resolved URL of the actual uploaded photo/video, if any.
  final String? fileUrl;

  /// The event this memory was tagged with, or empty when the guest did not
  /// pick one. The gallery only lists events that have at least one.
  final String eventId;

  bool get isVideo => type == 'Video';
  bool get hasMedia => fileUrl != null && fileUrl!.isNotEmpty;

  GuestUpload copyWith({UploadStatus? status}) {
    return GuestUpload(
      id: id,
      guestName: guestName,
      caption: caption,
      type: type,
      fileName: fileName,
      fileSizeBytes: fileSizeBytes,
      status: status ?? this.status,
      fileUrl: fileUrl,
      eventId: eventId,
    );
  }
}

class ChatMessage {
  const ChatMessage({required this.text, required this.isGuest});

  final String text;
  final bool isGuest;
}

class SupportQuestion {
  const SupportQuestion({
    required this.id,
    required this.question,
    required this.askedBy,
    this.answer,
  });

  /// Parses a `GET /api/chatbot/handoffs` row.
  factory SupportQuestion.fromApi(Map<String, dynamic> json) {
    final answer = json['answer'] as String?;
    return SupportQuestion(
      id: json['id']?.toString() ?? '',
      question: json['question'] as String? ?? '',
      askedBy: json['askedBy'] as String? ?? tr('Guest'),
      answer: (answer != null && answer.trim().isNotEmpty) ? answer : null,
    );
  }

  final String id;
  final String question;
  final String askedBy;
  final String? answer;

  bool get isAnswered => answer != null && answer!.isNotEmpty;

  SupportQuestion copyWith({String? answer}) {
    return SupportQuestion(
      id: id,
      question: question,
      askedBy: askedBy,
      answer: answer ?? this.answer,
    );
  }
}

class FeatureItem {
  const FeatureItem({
    required this.title,
    required this.subtitle,
    required this.icon,
  });

  final String title;
  final String subtitle;
  final IconData icon;
}
