import { auth } from '../firebase';
import { api } from './client';

export interface UploadProgress {
  progress: number;
  status: 'uploading' | 'processing' | 'done' | 'error';
  error?: string;
}

/**
 * Resizes and compresses an image file using the HTML5 Canvas API.
 */
const processImage = (file: File, maxSize = 512): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);

      let width = img.width;
      let height = img.height;

      // Calculate new dimensions preserving aspect ratio
      if (width > height) {
        if (width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        }
      } else {
        if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Failed to get canvas context'));
        return;
      }

      // Fill white background for transparent images converted to JPEG
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      // Draw and resize image
      ctx.drawImage(img, 0, 0, width, height);

      // Export as JPEG with 80% quality
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Canvas to Blob failed'));
        },
        'image/jpeg',
        0.8
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image'));
    };

    img.src = url;
  });
};

/**
 * Uploads an avatar image for the current user.
 * Compresses it here; the API stores it and updates the account.
 */
export const uploadAvatar = async (
  file: File,
  onProgress: (progress: UploadProgress) => void
): Promise<string> => {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User not authenticated');
  }

  try {
    // 1. Process image
    onProgress({ progress: 0, status: 'processing' });
    const processedBlob = await processImage(file);

    // 2. Upload through the API, which stores it and updates the account
    const form = new FormData();
    form.append('file', processedBlob, 'avatar.jpg');
    const { data } = await api.post<{ avatarUrl: string }>(`/users/${user.uid}/avatar`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => onProgress({ progress: e.total ? (e.loaded / e.total) * 100 : 0, status: 'uploading' }),
    });

    // 3. Pick up the new photo in this tab
    await user.reload();
    onProgress({ progress: 100, status: 'done' });
    return data.avatarUrl;
  } catch (error: any) {
    const message = error?.response?.data?.error || error?.message || 'Upload failed';
    onProgress({ progress: 0, status: 'error', error: message });
    throw new Error(message);
  }
};
