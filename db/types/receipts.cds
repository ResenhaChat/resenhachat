namespace apps.dflc.resenha.entities;

type MessageReceiptItem {
    User_ID     : UUID;
    DisplayName : String(100);
    ReadAt      : Timestamp;
    DeliveredAt : Timestamp;
};

type MessageReceiptsResult {
    Total          : Integer;
    ReadCount      : Integer;
    DeliveredCount : Integer;
    Items          : many MessageReceiptItem;
};
