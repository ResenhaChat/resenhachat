import { MessageReaction, MessageReactions } from '@models/apps/dflc/resenha/entities';
import { BaseModel } from './base';

export type MessageReactionProperties = {
    Id: string;
    MessageId: string;
    UserId: string;
    Emoji: string;
};

export class MessageReactionModel extends BaseModel {

    constructor(private readonly properties: MessageReactionProperties) { super(); }

    public static with(properties: MessageReactionProperties): MessageReactionModel {
        return new MessageReactionModel(properties);
    }

    public static mapModel(Reactions: MessageReactions): MessageReactionModel[] {

        return Reactions.map((Reaction: MessageReaction) => MessageReactionModel.with({
            Id: Reaction.ID as string,
            MessageId: Reaction.Message_ID as string,
            UserId: Reaction.User_ID as string,
            Emoji: Reaction.Emoji as string
        }));

    }

    public get Id() { return this.properties.Id; }

    public get MessageId() { return this.properties.MessageId; }

    public get UserId() { return this.properties.UserId; }

    public get Emoji() { return this.properties.Emoji; }

    public toEntityObject(): MessageReaction {

        return this.cleanEntity({
            ID: this.properties.Id,
            Message_ID: this.properties.MessageId,
            User_ID: this.properties.UserId,
            Emoji: this.properties.Emoji
        });

    }

}
