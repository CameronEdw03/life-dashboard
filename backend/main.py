from fastapi import FastAPI
from sqlmodel import SQLModel, Session, select
from database import engine 
from models.classes import Classes


app = FastAPI()

@app.on_event("startup")
def create_db_and_tables():
    SQLModel.metadata.create_all(engine)

#get all classes
@app.get("/classes")
def get_classes():
    with Session(engine) as session:
        statement = select(Classes)
        results = session.exec(statement).all()
        return results
#add classes
@app.post("/class/")
def add_classes(subject: Classes):
    with Session(engine) as session:
        session.add(subject)
        session.commit()
        session.refresh(subject)
        return subject
#get class by id
@app.get("/classes/{class_id}")
def get_class(class_id: int):
    with Session(engine) as session:
        statement = select(Classes).where(Classes.id == class_id)
        result = session.exec(statement).first()

        return result
