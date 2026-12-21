import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IChatMessage extends Document {
  matchId: string;
  userId: Types.ObjectId;
  username: string;
  text: string;
  moderationStatus: 'approved' | 'rejected';
  moderationReason?: string;
  timestamp: Date;
}

const chatMessageSchema = new Schema<IChatMessage>(
  {
    matchId: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, required: true },
    text: { type: String, required: true, maxlength: 500 },
    moderationStatus: { type: String, enum: ['approved', 'rejected'], default: 'approved' },
    moderationReason: { type: String },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

chatMessageSchema.index({ matchId: 1, timestamp: -1 });

export const ChatMessage = mongoose.model<IChatMessage>('ChatMessage', chatMessageSchema);
