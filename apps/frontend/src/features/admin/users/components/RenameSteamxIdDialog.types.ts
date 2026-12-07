/**
 * Type definitions for the RenameSteamxIdDialog component.
 *
 * This module defines the interface for the dialog that handles renaming
 * a user's SteamX ID in the admin panel.
 */

import type { User } from '../model/types';

/**
 * Props for the RenameSteamxIdDialog component.
 *
 * The dialog manages the entire rename workflow including:
 * - Form validation for the new SteamX ID
 * - API communication with the backend
 * - Error handling and display
 * - Success confirmation and cleanup
 *
 * @property user - The user object whose SteamX ID will be renamed
 * @property open - Whether the dialog is currently visible
 * @property onClose - Callback fired when the dialog closes (cancel or error)
 * @property onSuccess - Callback fired when rename succeeds
 */
export interface RenameSteamxIdDialogProps {
  user: User;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

/**
 * Form values for SteamX ID rename.
 *
 * This is the minimal form state needed to rename a SteamX ID.
 * The steamxId field is validated:
 * - Must not be empty
 * - Must follow the school's SteamX ID format
 * - Must not already be taken by another user in the same school
 *
 * @property steamxId - The new SteamX ID to assign to the user
 */
export interface RenameSteamxIdFormValues {
  steamxId: string;
}
