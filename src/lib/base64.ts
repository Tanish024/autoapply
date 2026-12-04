/** Converts a File/Blob ArrayBuffer to a base64 string without a data URL prefix. */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  try {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  } catch (error) {
    console.error("Failed to convert buffer to base64:", error);
    throw error;
  }
}

/** Decodes a base64 string into a Uint8Array. */
export function base64ToUint8Array(base64: string): Uint8Array {
  try {
    const clean = base64.includes(",") ? base64.split(",")[1] : base64;
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch (error) {
    console.error("Failed to decode base64 to Uint8Array:", error);
    throw error;
  }
}
