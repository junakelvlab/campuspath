-- Profile references to the catalogue (enables PostgREST embedding; catalogue deletions clear the choice).
alter table public.profiles drop constraint if exists profiles_course_fk;
alter table public.profiles add constraint profiles_course_fk foreign key (course_id) references public.courses(id) on delete set null;
alter table public.profiles drop constraint if exists profiles_institution_fk;
alter table public.profiles add constraint profiles_institution_fk foreign key (institution_id) references public.institutions(id) on delete set null;
alter table public.profiles drop constraint if exists profiles_programme_fk;
alter table public.profiles add constraint profiles_programme_fk foreign key (programme_id) references public.programmes(id) on delete set null;
notify pgrst, 'reload schema';
