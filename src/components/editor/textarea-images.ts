"use client";

import { useState, type ClipboardEvent, type DragEvent, type RefObject } from "react";
import { uploadImage, type ImageSource } from "@/lib/upload-image";

function imageFiles(data: DataTransfer | null): File[] {
  return data ? [...data.files].filter((file) => file.type.startsWith("image/")) : [];
}

/**
 * Paste, drop or pick images into a plain textarea: each is uploaded and embedded as ![[name]]
 * where the caret was, like the note editor does. `uploading` counts images still on their way.
 */
export function useTextareaImages({
  textareaRef,
  getValue,
  setValue,
  onError,
}: {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  /** The text as it is now (it may have changed while an image uploaded). */
  getValue: () => string;
  setValue: (value: string) => void;
  onError: (message: string) => void;
}) {
  const [uploading, setUploading] = useState(0);

  async function add(files: File[], source: ImageSource) {
    const textarea = textareaRef.current;
    let at = textarea ? textarea.selectionEnd : Number.MAX_SAFE_INTEGER;
    setUploading((count) => count + files.length);
    for (const file of files) {
      try {
        const name = await uploadImage(file, source);
        const value = getValue();
        const pos = Math.min(at, value.length);
        const before = value.slice(0, pos);
        const insert = `${before && !before.endsWith("\n") ? "\n" : ""}![[${name}]]\n`;
        const caret = pos + insert.length;
        setValue(before + insert + value.slice(pos));
        at = caret;
        requestAnimationFrame(() => {
          const element = textareaRef.current;
          if (element && document.activeElement === element) element.setSelectionRange(caret, caret);
        });
      } catch (error) {
        onError(error instanceof Error ? error.message : "Could not upload the image.");
      } finally {
        setUploading((count) => count - 1);
      }
    }
  }

  return {
    uploading,
    onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
      const files = imageFiles(event.clipboardData);
      if (!files.length) return;
      event.preventDefault();
      void add(files, "paste");
    },
    onDragOver(event: DragEvent<HTMLTextAreaElement>) {
      if (event.dataTransfer.types.includes("Files")) event.preventDefault();
    },
    onDrop(event: DragEvent<HTMLTextAreaElement>) {
      const files = imageFiles(event.dataTransfer);
      if (!files.length) return;
      event.preventDefault();
      void add(files, "file");
    },
    /** For a file picker (phones rarely paste images). */
    addFiles(files: File[]) {
      const images = files.filter((file) => file.type.startsWith("image/"));
      if (images.length) void add(images, "file");
    },
  };
}
