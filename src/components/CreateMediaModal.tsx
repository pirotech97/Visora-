import React from 'react';
import type {
  UserProfile,
  MediaRecord,
  VideoProjectRecord,
  MotionProjectRecord
} from '../types';
import { MediaStudio } from './MediaStudio';

interface CreateMediaModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile;
  credits: number | null;
  onCreditsChange: (newCredits: number) => void;
  onMediaGenerated: (media: MediaRecord) => void;
  onProjectGenerated?: (project: VideoProjectRecord) => void;
  onOpenRecharge: () => void;
  initialTab?: 'video' | 'audio' | 'musique' | 'motion';
  reeditMotionProject?: { token: number; project: MotionProjectRecord } | null;
  onConsumeReeditMotionProject?: () => void;
}

export const CreateMediaModal: React.FC<CreateMediaModalProps> = ({
  isOpen,
  onClose,
  user,
  credits,
  onCreditsChange,
  onOpenRecharge,
  initialTab = 'video',
  reeditMotionProject,
  onConsumeReeditMotionProject
}) => {
  return (
    <MediaStudio
      isOpen={isOpen}
      onClose={onClose}
      user={user}
      credits={credits}
      onCreditsChange={onCreditsChange}
      onOpenRecharge={onOpenRecharge}
      initialTab={initialTab}
      reeditMotionProject={reeditMotionProject}
      onConsumeReeditMotionProject={onConsumeReeditMotionProject}
    />
  );
};
