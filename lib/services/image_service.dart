import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

class ImageService {
  static const _cacheKey = 'findit_image_cache_map';
  static final ImageService _instance = ImageService._internal();
  factory ImageService() => _instance;
  ImageService._internal();

  final ImagePicker _picker = ImagePicker();

  Future<File?> pickImage() async {
    final XFile? image = await _picker.pickImage(
      source: ImageSource.camera,
      preferredCameraDevice: CameraDevice.rear,
    );

    if (image == null) return null;

    return File(image.path);
  }

  Future<List<File>> pickImagesFromGallery() async {
    final images = await _picker.pickMultiImage();
    return images.map((image) => File(image.path)).toList();
  }

  Future<String> saveImageBytes(List<int> bytes, String extension) async {
    final appDir = await getApplicationDocumentsDirectory();
    final imagesDir = Directory('${appDir.path}/images');
    if (!await imagesDir.exists()) {
      await imagesDir.create(recursive: true);
    }

    final safeExtension = RegExp(r'^\.[a-zA-Z0-9]+$').hasMatch(extension)
        ? extension.toLowerCase()
        : '.jpg';
    final file = File('${imagesDir.path}/${const Uuid().v4()}$safeExtension');
    await file.writeAsBytes(bytes, flush: true);
    return file.path;
  }

  Future<({List<int> bytes, bool compressed})> prepareBackupBytes(
    File imageFile,
  ) async {
    final sourceSize = await imageFile.length();
    if (sourceSize <= 450 * 1024) {
      return (bytes: await imageFile.readAsBytes(), compressed: false);
    }

    final tempPath = '${imageFile.path}.${const Uuid().v4()}.backup.jpg';
    try {
      final result = await FlutterImageCompress.compressAndGetFile(
        imageFile.absolute.path,
        tempPath,
        quality: 88,
        minWidth: 1600,
        minHeight: 1600,
        format: CompressFormat.jpeg,
      );
      if (result != null) {
        final bytes = await result.readAsBytes();
        if (bytes.length <= sourceSize * 0.9) {
          return (bytes: bytes, compressed: true);
        }
      }
    } finally {
      final tempFile = File(tempPath);
      if (await tempFile.exists()) await tempFile.delete();
    }
    return (bytes: await imageFile.readAsBytes(), compressed: false);
  }

  Future<File?> compressImage(File imageFile) async {
    final appDir = await getApplicationDocumentsDirectory();
    final imagesDir = Directory('${appDir.path}/images');

    if (!await imagesDir.exists()) {
      await imagesDir.create(recursive: true);
    }

    final fileName = '${const Uuid().v4()}.jpg';
    final targetPath = '${imagesDir.path}/$fileName';

    try {
      final result = await FlutterImageCompress.compressAndGetFile(
        imageFile.absolute.path,
        targetPath,
        quality: 70,
        minWidth: 1024,
        minHeight: 1024,
        format: CompressFormat.jpeg,
      );

      if (result == null) {
        return await _fallbackCompress(imageFile, targetPath);
      }

      final fileSize = await result.length();
      if (fileSize > 500 * 1024) {
        return await _fallbackCompress(imageFile, targetPath);
      }

      return File(result.path);
    } catch (e) {
      return await _fallbackCompress(imageFile, targetPath);
    }
  }

  Future<File> _fallbackCompress(File imageFile, String targetPath) async {
    final result = await FlutterImageCompress.compressAndGetFile(
      imageFile.absolute.path,
      targetPath,
      quality: 50,
      minWidth: 800,
      minHeight: 800,
      format: CompressFormat.jpeg,
    );

    if (result != null) {
      return File(result.path);
    }

    return await imageFile.copy(targetPath);
  }

  Future<void> deleteImage(String? imagePath) async {
    if (imagePath == null) return;

    final file = File(imagePath);
    if (await file.exists()) {
      await file.delete();
    }
  }

  Future<String?> getCompressedImagePath(String? imagePath) async {
    if (imagePath == null) return null;
    return imagePath;
  }

  String cacheKey(String collection, String recordId, String filename) =>
      '$collection:$recordId:$filename';

  Future<Map<String, String>> _readCache() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_cacheKey);
    if (raw == null || raw.isEmpty) return {};
    try {
      return (jsonDecode(raw) as Map<String, dynamic>).map(
        (key, value) => MapEntry(key, value.toString()),
      );
    } catch (_) {
      return {};
    }
  }

  Future<void> _writeCache(Map<String, String> map) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_cacheKey, jsonEncode(map));
  }

  Future<String?> getCachedPath(String key) async {
    final path = (await _readCache())[key];
    if (path == null) return null;
    if (await File(path).exists()) return path;
    await removeCache(key, deleteFile: false);
    return null;
  }

  Future<void> cachePath(String key, String path) async {
    final map = await _readCache();
    map[key] = path;
    await _writeCache(map);
  }

  Future<void> removeCache(String key, {bool deleteFile = true}) async {
    final map = await _readCache();
    final path = map.remove(key);
    await _writeCache(map);
    if (deleteFile && path != null) {
      await deleteImage(path);
    }
  }

  Future<void> pruneCache(String prefix, Set<String> keepNames) async {
    final map = await _readCache();
    final removed = map.keys
        .where((key) =>
            key.startsWith(prefix) &&
            !keepNames.contains(key.substring(prefix.length)))
        .toList();
    if (removed.isEmpty) return;
    for (final key in removed) {
      map.remove(key);
    }
    await _writeCache(map);
  }

  // 按缓存键复用已下载的本地照片，避免每次同步重复下载
  Future<String?> cachedOrDownload(
      String key, Uri url, String extension) async {
    final cached = await getCachedPath(key);
    if (cached != null) return cached;
    final response = await http.get(url);
    if (response.statusCode != 200) return null;
    final path = await saveImageBytes(response.bodyBytes, extension);
    await cachePath(key, path);
    return path;
  }
}
