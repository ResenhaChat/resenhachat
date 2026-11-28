import { MessageView, MessageViews } from '@models/apps/dflc/resenha/entities';
import { BaseModel } from './base';

export type MessageViewProperties = {
    Id: string;
    MessageId: string;
    UserId: string;
};

export class MessageViewModel extends BaseModel {

    constructor(private readonly properties: MessageViewProperties) { super(); }

    public static with(properties: MessageViewProperties): MessageViewModel {
        return new MessageViewModel(properties);
    }

    public static mapModel(Rows: MessageViews): MessageViewModel[] {

        return Rows.map((Row: MessageView) => MessageViewModel.with({
            Id: Row.ID as string,
            MessageId: Row.Message_ID as string,
            UserId: Row.User_ID as string
        }));

    }

    public get MessageId() { return this.properties.MessageId; }

    public get UserId() { return this.properties.UserId; }

    public toEntityObject(): MessageView {

        return this.cleanEntity({
            ID: this.properties.Id,
            Message_ID: this.properties.MessageId,
            User_ID: this.properties.UserId
        });

    }

}
