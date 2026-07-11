import { create } from "zustand";

type ModalKind = "challenge" | null;

interface UIState {
  modal: ModalKind;
  modalProps: Record<string, unknown>;
  openModal: (kind: ModalKind, props?: Record<string, unknown>) => void;
  closeModal: () => void;
}

export const useUI = create<UIState>((set) => ({
  modal: null,
  modalProps: {},
  openModal: (modal, modalProps = {}) => set({ modal, modalProps }),
  closeModal: () => set({ modal: null, modalProps: {} }),
}));
