from sqlmodel import SQLModel, Field


class Classes(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    subject: str 
    professor: str 
    